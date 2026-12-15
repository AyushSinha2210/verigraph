# Set up VeriGraph

## Before you start

- A Jira Cloud site where you are an organization admin. Teamwork Graph scopes require it.
- Node.js 22.23.4 or later in version 22, 24.22.1 or later in version 24, or 26.12.1 or later. Forge CLI 16.1.0 refuses older versions. The tests need version 24 or later.
- An Atlassian API token for `forge login`.

## Deploy

```sh
npm install
npx forge login
npx forge register verigraph
npm run deploy
npx forge install
```

`forge register` replaces the placeholder `app.id` in `manifest.yml`. Commit that change. `forge install` asks for the product (Jira) and your site.
