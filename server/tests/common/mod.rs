//! The sidecar binary under test, and small HTTP helpers shared by the e2e tests.
#![allow(dead_code)] // each test binary uses a different subset

use std::process::{Child, Command};
use std::time::Duration;

use e2e_tests::{find_available_port, LdkServerHandle};
use serde_json::Value;

/// The sidecar binary, configured purely through env like production.
pub struct Sidecar {
    child: Child,
    pub url: String,
}

impl Sidecar {
    /// Starts with auth off, in front of `node`, plus any extra env.
    pub async fn start(node: &LdkServerHandle, env: &[(&str, &str)]) -> Self {
        let port = find_available_port();
        let url = format!("http://127.0.0.1:{port}");
        let child = Command::new(env!("CARGO_BIN_EXE_mutiny-sidecar"))
            .env_clear()
            .env("RUST_LOG", "info")
            .env("WALLET_AUTH", "off")
            .env("LDK_CONFIG", &node.config_path)
            .env("PORT", port.to_string())
            .env("WALLET_PUBLIC_URL", &url)
            .envs(env.iter().copied())
            .spawn()
            .unwrap();
        let sidecar = Self { child, url };
        poll(|| async {
            reqwest::get(format!("{}/api/health", sidecar.url))
                .await
                .ok()
                .filter(|r| r.status().is_success())
        })
        .await;
        sidecar
    }

    pub async fn get(&self, path: &str) -> Value {
        get_json(&format!("{}{path}", self.url)).await
    }

    /// Calls one RPC the way the web app does. Returns the HTTP status and body.
    pub async fn rpc(&self, method: &str, body: Value) -> (u16, Value) {
        let response = reqwest::Client::new()
            .post(format!("{}/api/rpc/{method}", self.url))
            .json(&body)
            .send()
            .await
            .unwrap();
        let status = response.status().as_u16();
        (status, response.json().await.unwrap())
    }
}

impl Drop for Sidecar {
    fn drop(&mut self) {
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}

pub async fn get_json(url: &str) -> Value {
    let response = reqwest::get(url).await.unwrap();
    assert!(response.status().is_success(), "GET {url}: {}", response.status());
    response.json().await.unwrap()
}

pub async fn poll<T, F, Fut>(mut attempt: F) -> T
where
    F: FnMut() -> Fut,
    Fut: std::future::Future<Output = Option<T>>,
{
    tokio::time::timeout(Duration::from_secs(60), async {
        loop {
            if let Some(value) = attempt().await {
                return value;
            }
            tokio::time::sleep(Duration::from_millis(250)).await;
        }
    })
    .await
    .expect("timed out")
}
