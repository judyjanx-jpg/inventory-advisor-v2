# 📦 Inventory Advisor

AI-powered inventory management system for Amazon FBA sellers. Combines Sellerboard-style profit tracking, intelligent forecasting, purchase order management, and an AI advisor that helps you make better inventory decisions.

## 🚀 Features

- **AI-Driven Setup** - Conversational interview to configure your business
- **Profit Dashboard** - Sellerboard-style profit tracking (Revenue - Fees - COGS = Profit)
- **Multi-Channel SKU Support** - One master SKU, different channel SKUs (US, UK, CA)
- **Smart Forecasting** - Velocity-based demand forecasting with seasonality
- **Unified Purchasing** - Combined velocity for supplier orders
- **Separate FBA Replenishment** - Per-channel forecasts for FBA shipments
- **AI Advisor** - Floating chat that can answer questions and take actions
- **Approval System** - AI shows previews before making any changes

## 📋 Prerequisites

- Node.js 18+
- PostgreSQL 14+
- Anthropic API key (for AI features)

## 🛠️ Installation

### 1. Clone and install dependencies

```bash
git clone <your-repo-url>
cd inventory-advisor

# Install server dependencies
npm install

# Install client dependencies
cd client && npm install && cd ..
```

### 2. Set up environment variables

Create a `.env` file in the root directory:

```env
# Database
DATABASE_URL=postgresql://user:password@localhost:5432/inventory_advisor

# Server
PORT=3001
NODE_ENV=development

# Client URL (for CORS)
CLIENT_URL=http://localhost:5173

# AI (required for advisor and interview)
ANTHROPIC_API_KEY=sk-ant-api...

# Optional: Linnworks Integration
LINNWORKS_APP_ID=your-app-id
LINNWORKS_APP_SECRET=your-app-secret
LINNWORKS_INSTALLATION_TOKEN=your-token
LINNWORKS_AUTH_URL=https://api.linnworks.net/api/Auth/AuthorizeByApplication

# Optional: Amazon SP-API (configure in app settings)
# Credentials are stored encrypted in the database
```

### 3. Set up the database

```bash
# Create database
createdb inventory_advisor

# Run schema
psql -d inventory_advisor -f database/schema.sql
```

### 4. Start development servers

```bash
npm run dev
```

This starts both the backend (port 3001) and frontend (port 5173).

## 🚀 Deployment to Railway

### 1. Create a new Railway project

1. Go to [railway.app](https://railway.app)
2. Create new project
3. Add PostgreSQL service
4. Add new service from GitHub repo

### 2. Configure environment variables

In Railway dashboard, add these variables:

```
DATABASE_URL=${{Postgres.DATABASE_URL}}
PORT=3001
NODE_ENV=production
CLIENT_URL=https://your-app.up.railway.app
ANTHROPIC_API_KEY=sk-ant-api...
```

### 3. Configure build settings

- Build command: `npm install && cd client && npm install && npm run build && cd ..`
- Start command: `npm start`

### 4. Deploy

Railway will automatically deploy when you push to your repository.

## 📁 Project Structure

```
inventory-advisor/
├── database/
│   └── schema.sql           # PostgreSQL schema
├── server/
│   ├── index.js             # Express server
│   ├── services/
│   │   ├── advisorService.js    # AI advisor logic
│   │   ├── interviewService.js  # Setup interview
│   │   ├── amazonService.js     # Amazon SP-API
│   │   ├── linnworksService.js  # Linnworks API
│   │   └── syncService.js       # Data sync
│   ├── routes/
│   │   ├── advisor.js
│   │   ├── interview.js
│   │   ├── products.js
│   │   ├── inventory.js
│   │   ├── profits.js
│   │   └── ...
│   └── utils/
│       └── db.js            # Database connection
├── client/
│   ├── src/
│   │   ├── App.jsx
│   │   ├── pages/
│   │   │   ├── Dashboard.jsx
│   │   │   ├── Interview.jsx
│   │   │   ├── Products.jsx
│   │   │   ├── Inventory.jsx
│   │   │   ├── PurchaseOrders.jsx
│   │   │   ├── Shipments.jsx
│   │   │   ├── Suppliers.jsx
│   │   │   ├── Profits.jsx
│   │   │   └── Settings.jsx
│   │   └── components/
│   │       ├── Layout.jsx
│   │       └── FloatingAdvisor.jsx
│   └── package.json
├── package.json
└── README.md
```

## 🔌 Connecting Amazon

1. Register as an Amazon Developer
2. Create a Selling Partner API application
3. Get OAuth credentials
4. In app Settings, add Amazon connection
5. Authorize the app to access your seller account

## 📊 How It Works

### Multi-Channel SKU System

```
Master SKU: MJBC116 (your internal SKU)
├── Amazon US: MJBC116
├── Amazon UK: MJBC116-UK-FBA  
├── Amazon CA: MJBC116-CA
└── Supplier:  GC-1842
```

### Purchasing vs FBA Replenishment

- **Purchasing**: Uses COMBINED velocity across all channels
  - "MJBC116 sells 15/day total → Order 500 units from supplier"
  
- **FBA Replenishment**: Uses PER-CHANNEL velocity
  - "US sells 8/day → Send 200 to US FBA"
  - "UK sells 4/day → Send 100 to UK FBA"

### AI Advisor Approval System

The AI advisor NEVER makes changes without showing a preview:

```
┌────────────────────────────────────────────┐
│ 📋 PROPOSED ACTION: Create Purchase Order  │
│                                            │
│ Supplier: Golden Chain Co                  │
│ Items: 3 products                          │
│ Total: $1,800                              │
│                                            │
│ [✅ Approve]  [✏️ Modify]  [❌ Cancel]     │
└────────────────────────────────────────────┘
```

## 🛡️ Security

- API credentials are stored encrypted in the database
- All AI actions require explicit approval
- Role-based permissions (owner, manager, staff, VA)
- Audit log for all changes

## 📝 License

MIT

## 🤝 Support

For issues or questions, please open a GitHub issue.
