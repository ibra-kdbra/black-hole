# Commit signing

Commits in this repository are signed with GPG so GitHub marks them
**Verified**.

## The key

| Field | Value |
| --- | --- |
| Key ID | `5967E49BC0649448` |
| Type | Ed25519, no expiry, no passphrase |
| Identity | `ibra-kdbra <135609275+ibra-kdbra@users.noreply.github.com>` |

It is a dedicated signing key: it cannot encrypt, and it is used for
nothing but commit signatures.

## One-time setup

### 1. Register the public key on GitHub

Paste the public key at <https://github.com/settings/gpg/new>. GitHub
verifies retroactively, so every commit already signed with it becomes
Verified as soon as the key is registered.

### 2. Sign from your own machine

```bash
gpg --import signing-key-private.asc
git config --global user.signingkey 5967E49BC0649448
git config --global commit.gpgsign true
git config --global gpg.format openpgp
```

## Verifying

```bash
git log --format='%G? %GK %s' -5
```

`G` means a good signature, `N` means unsigned.

## Notes

- Keep the private key file out of the repository and out of chat or
  issue text; it only ever belongs in your local GPG keyring.
- To revoke: delete the key at <https://github.com/settings/keys> and
  re-sign future commits with a replacement key.
