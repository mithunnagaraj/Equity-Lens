# Optional encrypted credential vault — local development

The request-only provider mode continues to work without this feature. The vault is opt-in; it fails closed unless its server credentials and encryption keyring are configured.

## Configuration

1. Confirm migration `20261206211124_credential_session_check.sql` is present in the target database. It was applied to the existing EquityLens development project. A new isolated database must replay all three migrations.
2. In your local, git-ignored `.env.local`, set `SUPABASE_SERVICE_ROLE_KEY` using the server-side service role/secret key for the same project from its dashboard. Never place it in NEXT_PUBLIC variables, GitHub, a browser console, or chat.
3. Generate a 32-byte encryption key locally with `openssl rand -base64 32`. Store it in `EQUITYLENS_CREDENTIAL_KEYS` as a JSON map, e.g. `'{"1":"<locally generated base64>"}'`. Set `EQUITYLENS_ACTIVE_KEY_VERSION=1`. Do not share the key; retain a secure backup. Never generate production key material in CI.
4. Restart Next.js. Sign in with a verified account, then use the optional encrypted credentials panel. Explicit consent is required to store or replace a credential. Use restricted provider keys only.

The server authenticates the bearer token and checks the database session before every credential operation. The service-role client is used only on the server; every existing-row operation is filtered by authenticated user ID and provider (listing is filtered by user ID). Request bodies cannot select another user ID. The client receives safe metadata only, never ciphertext, keyring or plaintext. Encryption uses AES-256-GCM, a random 12-byte nonce, 16-byte tag and AAD bound to user, provider and version. Saving, re-encryption and provider calls share the 20/day quota; listing and deleting do not consume quota. Deletion does not require the encryption keyring.

## Rotation

Add a second random encryption key to the keyring and set the active version to 2; preserve version 1. Users can re-encrypt their saved credentials using the panel. Rotation uses a conditional update to avoid overwriting a concurrently replaced credential. Retire old keys only after independently verifying that all records have migrated, including retained backups, and after confirming recovery procedures. This is manual per-credential rotation, not automatic fleet-wide migration. The database status remains unverified until a separate verification lifecycle is implemented; the model test result is shown in the UI, not persisted as verified status.

Deleting the encrypted record does not revoke an upstream provider key. Users must revoke compromised keys at the provider. The server process still handles plaintext transiently; no third-party production KMS or centralized secret rotation is provisioned.

## Release gates

This is development implementation, not a production security signoff. Run unit/route tests and build via CI. Perform end-to-end save/list/use/rotate/delete tests against an isolated Supabase project with two verified users and restricted keys. Check secret exposure in browser bundles, logs, monitoring and data APIs. Use environment-specific keyrings and server keys; never use hosted production secrets in CI. If the keyring is lost, ciphertext cannot be recovered. Keep persistent storage disabled until review and live tests pass.
