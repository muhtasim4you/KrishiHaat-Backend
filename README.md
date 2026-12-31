# KrishiHaat Server

The Express API for [KrishiHaat](https://github.com/muhtasim4you/KrishiHaat), a farm-to-home harvest pre-order platform.

Each feature in `src/modules` has its own route, controller, service and Mongoose model where it owns a collection.

## Run locally

```bash
npm install
npm run dev
```

Create a `.env` file:

| Variable | Purpose |
| --- | --- |
| `MONGODB_URI`, `MONGODB_DB_NAME` | Database, a replica set such as MongoDB Atlas |
| `CLIENT_URL`, `FRONTEND_URL` | Client URL, for tokens, redirects and CORS |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | Stripe payments |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | AI assistant |

## Demo data

`npm run seed` adds demo crops, batches and orders, plus two verified operators and a buyer. It needs `SEED_PASSWORD`, the password for those accounts, and a running client at `CLIENT_URL`. It is safe to run again.

## API

| Access | Endpoints |
| --- | --- |
| Public | `GET /api/batches`, `GET /api/batches/:id`, `GET /api/crops` |
| Buyer | `POST /api/orders`, `GET /api/orders/my`, `GET /api/payments/my`, `POST /api/ai/chat` |
| Operator | `GET /api/batches/my`, `GET /api/batches/:id/orders`, `GET /api/operator/stats` |
| Verified operator | `POST /api/batches`, `PATCH /api/batches/:id`, `PATCH /api/batches/:id/status`, `DELETE /api/batches/:id` |
| Admin | `POST/PATCH/DELETE /api/crops`, `GET /api/admin/users`, `PATCH /api/admin/users/:id/verify`, `GET /api/admin/batches`, `GET /api/admin/payments`, `GET /api/admin/stats` |
