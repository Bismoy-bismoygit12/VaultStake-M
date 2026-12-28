# Self-host on a VPS with Docker

This folder runs VaultStake (app + its own PostgreSQL) as an isolated Docker Compose
project called `mosswire`. It is built to sit next to other sites on the same server:

- Container, network and volume names all start with `mosswire`, so they never clash.
- The app listens only on `127.0.0.1:APP_PORT` (default 5181). The internet reaches it
  through the server's existing reverse proxy (nginx, Caddy or Traefik), which also does HTTPS.
- PostgreSQL publishes no port. Only the app container can reach it.

Railway does not use these files and keeps deploying as before.

## Run

```sh
git clone https://github.com/Bismoy-bismoygit12/VaultStake-M.git mosswire
cd mosswire/deploy/vps
cp .env.example .env      # then edit .env (pick a free APP_PORT, set secrets and your domain)
docker compose up -d --build
docker compose ps         # both should become "healthy"
curl -I http://127.0.0.1:5181/
```

## Update

```sh
cd mosswire && git pull && cd deploy/vps && docker compose up -d --build
```

## nginx example

```nginx
server {
    server_name vaultstake.example.com;
    location / {
        proxy_pass http://127.0.0.1:5181;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

Then `sudo certbot --nginx -d vaultstake.example.com` for HTTPS.

## Backup the database

```sh
docker exec mosswire-db pg_dump -U mosswire mosswire > mosswire-$(date +%F).sql
```
