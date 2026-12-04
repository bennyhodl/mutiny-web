//! End to end: a token issued from the wallet's Access tokens page is all an
//! outside app needs, it can do only what it was granted, and revoking it locks
//! the app out. Real sidecar binary, real ldk-server.

mod common;

use common::Sidecar;
use e2e_tests::{LdkServerHandle, TestBitcoind};
use ldk_server_client::client::LdkServerClient;
use ldk_server_client::error::LdkServerErrorCode;
use ldk_server_grpc::api::{Bolt11ReceiveRequest, ListPaymentsRequest, OnchainReceiveRequest};
use serde_json::json;

#[tokio::test(flavor = "multi_thread")]
async fn issued_token_works_within_its_permissions_until_revoked() {
    let bitcoind = TestBitcoind::new();
    let node = LdkServerHandle::start(&bitcoind).await;
    let sidecar = Sidecar::start(&node, &[]).await;

    // What the page offers comes from ldk-server itself.
    let access = sidecar.get("/api/access").await;
    let presets = access["presets"].as_array().unwrap();
    let names: Vec<&str> = presets.iter().map(|p| p["name"].as_str().unwrap()).collect();
    assert_eq!(names, ["readonly", "invoice", "admin"], "least access first");
    let readonly: Vec<String> = serde_json::from_value(presets[0]["permissions"].clone()).unwrap();
    assert!(readonly.contains(&"payments:read".to_string()));
    assert!(access["permissions"].as_array().unwrap().contains(&json!("macaroons:manage")));

    // The wallet's own token is the one the sidecar holds, and it is admin.
    let (status, me) = sidecar.rpc("GetPermissions", json!({})).await;
    assert_eq!(status, 200, "{me}");
    let wallet_id = me["macaroon"]["id"].as_str().unwrap().to_string();
    assert_eq!(me["macaroon"]["permissions"], json!(["admin"]));

    let (status, created) =
        sidecar.rpc("CreateMacaroon", json!({ "name": "website", "permissions": readonly })).await;
    assert_eq!(status, 200, "{created}");
    let token = created["token"].as_str().unwrap().to_string();
    let id = created["macaroon"]["id"].as_str().unwrap().to_string();
    assert_ne!(id, wallet_id);

    let (_, listed) = sidecar.rpc("ListMacaroons", json!({})).await;
    let names: Vec<&str> = listed["macaroons"]
        .as_array()
        .unwrap()
        .iter()
        .map(|m| m["name"].as_str().unwrap())
        .collect();
    assert!(names.contains(&"website"), "{listed}");

    // The token, the certificate and the address from the page are enough to connect.
    let app = LdkServerClient::new(
        access["grpc_address"].as_str().unwrap().to_string(),
        token,
        access["tls_cert"].as_str().unwrap().as_bytes(),
    )
    .unwrap();
    app.list_payments(ListPaymentsRequest { page_token: None }).await.unwrap();

    // Read-only means read-only, whatever the app asks for.
    let refused = app
        .bolt11_receive(Bolt11ReceiveRequest {
            amount_msat: Some(1_000),
            description: None,
            expiry_secs: 600,
        })
        .await
        .unwrap_err();
    assert_eq!(refused.error_code, LdkServerErrorCode::AuthorizationError, "{}", refused.message);
    let refused = app.onchain_receive(OnchainReceiveRequest {}).await.unwrap_err();
    assert_eq!(refused.error_code, LdkServerErrorCode::AuthorizationError, "{}", refused.message);

    let (status, body) = sidecar.rpc("RevokeMacaroon", json!({ "id": id })).await;
    assert_eq!(status, 200, "{body}");
    let locked_out = app.list_payments(ListPaymentsRequest { page_token: None }).await.unwrap_err();
    assert_eq!(locked_out.error_code, LdkServerErrorCode::AuthError, "{}", locked_out.message);

    // The wallet keeps working, and the node will not let its last admin token go.
    let (status, _) = sidecar.rpc("ListPayments", json!({})).await;
    assert_eq!(status, 200);
    let (status, body) = sidecar.rpc("RevokeMacaroon", json!({ "id": wallet_id })).await;
    assert_ne!(status, 200, "{body}");
}
