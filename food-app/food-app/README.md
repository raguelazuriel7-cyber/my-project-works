# TastyBox - Food Ordering App

Three-tier web application.

| Tier | Folder | Technology |
|---|---|---|
| Presentation | `frontend/` | HTML, CSS, JavaScript |
| Application | `backend/` | Node.js, Express REST API |
| Data | `database/` | SQLite |

## Features
**Customer:** register, login, logout, search and filter menu, cart, place order (cash on delivery), order history and status, cancel before preparation.

**Admin:** add food, change price, mark sold out, view all orders, update order status, sales total.

## Run
Install Node.js 24 or newer, then:

    npm install
    npm start

Open http://localhost:3000

The first run prints the admin email and password in the terminal. Save it.

Note: this is a learning project. It has no online payment or login attempt limit and is not ready for real customers.
