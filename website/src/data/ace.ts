export const ACE_META = {
  name: "Ace",
  version: __ACE_VERSION__.replace(/^v/i, "").replace(/^(\d+\.\d+)\.\d+/, "$1"),
  commit: __ACE_COMMIT__,
  defaultPrefix: "a.",
  inviteUrl:
    "https://web.fluxer.app/oauth2/authorize?client_id=1565400101596172288&scope=bot&permissions=18014398509829120",
  repoUrl: "https://github.com/horizzon3507/ace",
  licenseUrl: "https://github.com/horizzon3507/ace/blob/main/LICENSE",
  licenseName: "AGPL-3.0",
  framework: "Yuzuha 0.8",
  runtime: "Node 22.21+",
  maxConcurrentAuthors: 3,
} as const;
