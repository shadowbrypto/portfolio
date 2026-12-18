# The admin page

`/admin` changes the book's contents (see `src/content/README.md` for what those are).

- **On this machine:** `npm start`, then http://localhost:3100/admin. No sign-in; it answers only this computer
  and writes the files directly (`server.mjs`).
- **On the published site:** `https://<your site>/admin`, from any device. It opens only to your passkey (Face ID,
  Touch ID or a security key). Each save becomes a commit in the GitHub repository and the host rebuilds the site,
  so a change is live in a minute or two (`remote.mjs`, run by `netlify/functions/admin.mjs`).

## Setting up the published admin (once)

1. **Put the project on GitHub.** A private repository is fine.
2. **Create the site on Netlify** from that repository. The build settings are read from `netlify.toml`.
3. **Make a GitHub token** for saving: GitHub → Settings → Developer settings → Fine-grained tokens → Generate.
   Repository access: *Only select repositories* → this one. Permissions: *Contents: Read and write*. Nothing else.
4. **Make two secrets** in a terminal:
   - `openssl rand -hex 32` (the session secret)
   - `openssl rand -hex 24` (the setup code; keep it at hand for step 6)
5. **Set the environment variables** on Netlify (Site configuration → Environment variables), then redeploy:

   | Name | Value |
   | --- | --- |
   | `ADMIN_ORIGIN` | The site's address, exactly, without a slash at the end: `https://example.netlify.app` |
   | `SESSION_SECRET` | The first secret |
   | `ADMIN_SETUP_CODE` | The second secret |
   | `GITHUB_TOKEN` | The token from step 3 |
   | `GITHUB_REPO` | `owner/name` of the repository |
   | `GITHUB_BRANCH` | Only if the site is not built from `main` |

6. **Make your passkey.** Open `https://<your site>/admin` on your phone, paste the setup code, press
   "Make a passkey" and confirm with Face ID. You are in.
7. **Delete `ADMIN_SETUP_CODE`** on Netlify and redeploy. From then on no passkey can be added by anybody.

## Afterwards

- **Signing in:** open `/admin`, press the button, look at the phone. A sign-in lasts twelve hours.
- **Another device:** a passkey made on an iPhone or Mac is shared with your other Apple devices through iCloud
  Keychain. For anything else, set `ADMIN_SETUP_CODE` again, use "Add a passkey on this device", then delete it.
- **Lost every device:** set `ADMIN_SETUP_CODE` again and make a new passkey.
- **Changing the site's address** (a custom domain): passkeys belong to an address. Update `ADMIN_ORIGIN`, set
  the setup code, make a passkey at the new address.
- **Shutting the admin completely:** delete `SESSION_SECRET`. Changing it signs everybody out.
- **Rotating the token:** make a new one, replace `GITHUB_TOKEN`, delete the old one on GitHub.
- A change made on the published admin is in GitHub, not on your machine: `git pull` before working locally.

Secrets live only in the host's environment variables. None is in the code or in the built site.

## Town suggestions

`src/admin/cities.json` is the list the coffee form suggests towns from: names and map positions of about 7,300
towns and cities, taken from Natural Earth's populated places (public domain, naturalearthdata.com). It is
fetched only when a town is typed on the admin page, never by the book.
