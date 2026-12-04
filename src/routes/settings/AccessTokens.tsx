import { KeyRound, Trash2 } from "lucide-solid";
import {
    createMemo,
    createResource,
    createSignal,
    For,
    Show,
    Suspense
} from "solid-js";

import {
    BackLink,
    Button,
    Checkbox,
    ConfirmDialog,
    CopyButton,
    DefaultMain,
    InfoBox,
    LargeHeader,
    MutinyWalletGuard,
    NavBar,
    NiceP,
    SettingsCard,
    showToast,
    SimpleInput,
    StyledRadioGroup,
    TinyText,
    VStack
} from "~/components";
import { useI18n } from "~/i18n/context";
import {
    access,
    CreateMacaroonResponse,
    GetPermissionsResponse,
    ListMacaroonsResponse,
    MacaroonInfo,
    rpc
} from "~/logic/ldkApi";
import { eify } from "~/utils";

const CUSTOM = "custom";

function Chips(props: { values: string[] }) {
    return (
        <div class="flex flex-wrap gap-1">
            <For each={props.values}>
                {(v) => (
                    <span class="rounded bg-m-grey-750 px-2 py-0.5 font-mono text-xs">
                        {v}
                    </span>
                )}
            </For>
        </div>
    );
}

function TokenRow(props: {
    macaroon: MacaroonInfo;
    isWallet: boolean;
    refetch: () => void;
}) {
    const i18n = useI18n();
    const [confirmOpen, setConfirmOpen] = createSignal(false);
    const [revoking, setRevoking] = createSignal(false);

    async function revoke() {
        setRevoking(true);
        try {
            await rpc("RevokeMacaroon", { id: props.macaroon.id });
            props.refetch();
        } catch (e) {
            showToast(eify(e));
        } finally {
            setRevoking(false);
            setConfirmOpen(false);
        }
    }

    return (
        <div class="flex items-start gap-3 px-4 py-3">
            <KeyRound class="mt-0.5 h-5 w-5 shrink-0 text-m-grey-350" />
            <div class="flex min-w-0 flex-1 flex-col gap-1">
                <span class="truncate">
                    {props.macaroon.name}
                    <Show when={props.isWallet}>
                        <span class="text-m-grey-400">
                            {" "}
                            · {i18n.t("settings.access_tokens.this_wallet")}
                        </span>
                    </Show>
                </span>
                <span class="font-mono text-xs text-m-grey-400">
                    {props.macaroon.id.slice(0, 16)}
                </span>
                <Chips values={props.macaroon.permissions} />
                <Show when={props.macaroon.caveats.length}>
                    <Chips values={props.macaroon.caveats} />
                </Show>
            </div>
            <Show when={!props.isWallet}>
                <button
                    class="shrink-0 rounded-lg p-2 text-m-red hover:bg-white/5"
                    onClick={() => setConfirmOpen(true)}
                    aria-label={i18n.t("settings.access_tokens.revoke")}
                >
                    <Trash2 class="h-5 w-5" />
                </button>
            </Show>
            <ConfirmDialog
                loading={revoking()}
                open={confirmOpen()}
                onConfirm={revoke}
                onCancel={() => setConfirmOpen(false)}
            >
                {i18n.t("settings.access_tokens.revoke_confirm", {
                    name: props.macaroon.name
                })}
            </ConfirmDialog>
        </div>
    );
}

/** Shown once after creation: everything an outside app needs to connect. */
function NewToken(props: {
    created: CreateMacaroonResponse;
    grpcAddress: string;
    tlsCert: string;
}) {
    const i18n = useI18n();
    return (
        <SettingsCard
            title={i18n.t("settings.access_tokens.created", {
                name: props.created.macaroon?.name ?? ""
            })}
        >
            <div class="flex flex-col gap-4 p-4">
                <InfoBox accent="red">
                    {i18n.t("settings.access_tokens.shown_once")}
                </InfoBox>
                <For
                    each={[
                        {
                            label: i18n.t("settings.access_tokens.token"),
                            value: props.created.token
                        },
                        {
                            label: i18n.t("settings.access_tokens.tls_cert"),
                            value: props.tlsCert
                        },
                        {
                            label: i18n.t(
                                "settings.access_tokens.grpc_address"
                            ),
                            value: props.grpcAddress
                        }
                    ]}
                >
                    {(item) => (
                        <div class="flex flex-col gap-1">
                            <TinyText>{item.label}</TinyText>
                            <p class="truncate font-mono text-sm">
                                {item.value}
                            </p>
                            <CopyButton text={item.value} />
                        </div>
                    )}
                </For>
            </div>
        </SettingsCard>
    );
}

/** Tokens outside apps use to reach the node, each with its own permissions. */
export function AccessTokens() {
    const i18n = useI18n();
    const [info] = createResource(access);
    const [tokens, { refetch }] = createResource(async () => {
        const [list, me] = await Promise.all([
            rpc<ListMacaroonsResponse>("ListMacaroons"),
            rpc<GetPermissionsResponse>("GetPermissions")
        ]);
        return { list: list.macaroons ?? [], walletId: me.macaroon?.id };
    });

    const [name, setName] = createSignal("");
    const [preset, setPreset] = createSignal("readonly");
    const [custom, setCustom] = createSignal<string[]>([]);
    const [creating, setCreating] = createSignal(false);
    const [error, setError] = createSignal<string>();
    const [created, setCreated] = createSignal<CreateMacaroonResponse>();

    const permissions = createMemo(() =>
        preset() === CUSTOM
            ? custom()
            : (info()?.presets.find((p) => p.name === preset())?.permissions ??
              [])
    );

    function toggle(permission: string, on: boolean) {
        setCustom((list) =>
            on ? [...list, permission] : list.filter((p) => p !== permission)
        );
    }

    async function create(e: Event) {
        e.preventDefault();
        setError(undefined);
        setCreating(true);
        try {
            const res = await rpc<CreateMacaroonResponse>("CreateMacaroon", {
                name: name().trim(),
                permissions: permissions()
            });
            setCreated(res);
            setName("");
            refetch();
        } catch (err) {
            setError(eify(err).message);
        } finally {
            setCreating(false);
        }
    }

    return (
        <MutinyWalletGuard>
            <DefaultMain>
                <BackLink href="/settings" title={i18n.t("settings.header")} />
                <LargeHeader>
                    {i18n.t("settings.access_tokens.title")}
                </LargeHeader>
                <VStack>
                    <NiceP>
                        {i18n.t("settings.access_tokens.description")}
                    </NiceP>
                    <Show when={created()}>
                        {(c) => (
                            <NewToken
                                created={c()}
                                grpcAddress={info()?.grpc_address ?? ""}
                                tlsCert={info()?.tls_cert ?? ""}
                            />
                        )}
                    </Show>
                    <SettingsCard
                        title={i18n.t("settings.access_tokens.tokens")}
                    >
                        <Suspense>
                            <For each={tokens.latest?.list}>
                                {(macaroon) => (
                                    <TokenRow
                                        macaroon={macaroon}
                                        isWallet={
                                            macaroon.id ===
                                            tokens.latest?.walletId
                                        }
                                        refetch={refetch}
                                    />
                                )}
                            </For>
                        </Suspense>
                    </SettingsCard>
                    <SettingsCard
                        title={i18n.t("settings.access_tokens.create")}
                    >
                        <form class="flex flex-col gap-4 p-4" onSubmit={create}>
                            <SimpleInput
                                type="text"
                                value={name()}
                                placeholder={i18n.t(
                                    "settings.access_tokens.name_placeholder"
                                )}
                                onInput={(e) => setName(e.currentTarget.value)}
                            />
                            <Show when={info()}>
                                {(a) => (
                                    <>
                                        <StyledRadioGroup
                                            vertical
                                            initialValue={preset()}
                                            onValueChange={setPreset}
                                            choices={[
                                                ...a().presets.map((p) => ({
                                                    value: p.name,
                                                    label: i18n.t(
                                                        `settings.access_tokens.presets.${p.name}`
                                                    ),
                                                    caption:
                                                        p.permissions.join(", ")
                                                })),
                                                {
                                                    value: CUSTOM,
                                                    label: i18n.t(
                                                        "settings.access_tokens.presets.custom"
                                                    ),
                                                    caption: i18n.t(
                                                        "settings.access_tokens.presets.custom_caption"
                                                    )
                                                }
                                            ]}
                                        />
                                        <Show when={preset() === CUSTOM}>
                                            <div class="flex flex-col gap-2">
                                                <For
                                                    each={a().permissions.filter(
                                                        (p) => p !== "admin"
                                                    )}
                                                >
                                                    {(p) => (
                                                        <Checkbox
                                                            label={p}
                                                            checked={custom().includes(
                                                                p
                                                            )}
                                                            onChange={(on) =>
                                                                toggle(p, on)
                                                            }
                                                        />
                                                    )}
                                                </For>
                                            </div>
                                        </Show>
                                    </>
                                )}
                            </Show>
                            <Button
                                layout="small"
                                intent="blue"
                                type="submit"
                                loading={creating()}
                                disabled={
                                    !name().trim() || !permissions().length
                                }
                            >
                                {i18n.t("settings.access_tokens.create")}
                            </Button>
                            <Show when={error()}>
                                <InfoBox accent="red">{error()}</InfoBox>
                            </Show>
                        </form>
                    </SettingsCard>
                </VStack>
            </DefaultMain>
            <NavBar activeTab="settings" />
        </MutinyWalletGuard>
    );
}
