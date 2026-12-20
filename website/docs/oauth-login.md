# Fluxer OAuth callback

The website starts account login at `/api/auth/login`. The API builds the authorization URL and receives the callback at `/api/auth/callback`; the website must not build or double-encode an authorization URL itself.

For `https://tryace.site`, register exactly:

```text
https://tryace.site/api/auth/callback
```

in the Fluxer OAuth application for client `1565400101596172288`. Scheme, hostname, path and trailing slash must match the callback sent by the API. The dashboard displays the callback reported by `/api/me`, falling back to the current origin plus `/api/auth/callback`.

An “unregistered redirect_uri” error requires changing that external application registration. A frontend change cannot register a callback. No external OAuth registration or API deployment is performed by this website change.
