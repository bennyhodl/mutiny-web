import { A } from "@solidjs/router";
import { ChevronRight } from "lucide-solid";
import { For, Show } from "solid-js";

import {
    BackLink,
    DefaultMain,
    ExternalLink,
    LargeHeader,
    NavBar,
    SettingsCard,
    TinyText,
    VStack
} from "~/components";
import { useI18n } from "~/i18n/context";

function SettingsLinkList(props: {
    header: string;
    links: {
        href: string;
        text: string;
        caption?: string;
        accent?: "red" | "green";
        disabled?: boolean;
    }[];
}) {
    return (
        <SettingsCard title={props.header}>
            <For each={props.links}>
                {(link) => (
                    <A
                        href={link.href}
                        class="flex w-full flex-col gap-1 px-4 py-2 no-underline hover:bg-m-grey-750 active:bg-m-grey-900"
                        classList={{
                            "opacity-50 cursor pointer-events-none grayscale":
                                link.disabled
                        }}
                    >
                        <div class="flex justify-between">
                            <span
                                classList={{
                                    "text-m-red": link.accent === "red",
                                    "text-m-green": link.accent === "green"
                                }}
                            >
                                {link.text}
                            </span>
                            <ChevronRight />
                        </div>
                        <Show when={link.caption}>
                            <div class="text-sm text-m-grey-400">
                                {link.caption}
                            </div>
                        </Show>
                    </A>
                )}
            </For>
        </SettingsCard>
    );
}

export function Settings() {
    const i18n = useI18n();
    // eslint-disable-next-line @typescript-eslint/ban-ts-comment
    // @ts-ignore
    const RELEASE_VERSION = import.meta.env.__RELEASE_VERSION__;
    // eslint-disable-next-line @typescript-eslint/ban-ts-comment
    // @ts-ignore
    const COMMIT_HASH = import.meta.env.__COMMIT_HASH__;

    return (
        <DefaultMain>
            <BackLink />
            <LargeHeader>{i18n.t("settings.header")}</LargeHeader>
            <VStack biggap>
                <SettingsLinkList
                    header={i18n.t("settings.general")}
                    links={[
                        {
                            href: "/settings/node",
                            text: i18n.t("settings.node.title"),
                            caption: i18n.t("settings.node.caption")
                        },
                        {
                            href: "/settings/channels",
                            text: i18n.t("settings.channels.title")
                        },
                        {
                            href: "/settings/connect-apps",
                            text: i18n.t("settings.connect_apps.title"),
                            caption: i18n.t("settings.connect_apps.caption")
                        },
                        {
                            href: "/settings/access-tokens",
                            text: i18n.t("settings.access_tokens.title"),
                            caption: i18n.t("settings.access_tokens.caption")
                        },
                        {
                            href: "/settings/security",
                            text: i18n.t("settings.security.title"),
                            caption: i18n.t("settings.security.caption")
                        }
                    ]}
                />
                <SettingsLinkList
                    header={i18n.t("settings.appearance")}
                    links={[
                        {
                            href: "/settings/currency",
                            text: i18n.t("settings.currency.title"),
                            caption: i18n.t("settings.currency.caption")
                        },
                        {
                            href: "/settings/language",
                            text: i18n.t("settings.language.title"),
                            caption: i18n.t("settings.language.caption")
                        }
                    ]}
                />
                <div class="flex justify-center pb-8">
                    <TinyText>
                        {i18n.t("settings.version")} {RELEASE_VERSION}{" "}
                        <ExternalLink
                            href={`https://github.com/MutinyWallet/mutiny-web/commits/${COMMIT_HASH}`}
                        >
                            {COMMIT_HASH}
                        </ExternalLink>
                    </TinyText>
                </div>
            </VStack>
            <NavBar activeTab="settings" />
        </DefaultMain>
    );
}
