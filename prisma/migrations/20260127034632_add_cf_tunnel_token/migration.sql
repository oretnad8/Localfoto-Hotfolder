-- CreateTable
CREATE TABLE "kiosk_config" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT DEFAULT 1,
    "branding_logo_path" TEXT,
    "branding_welcome_text" TEXT,
    "branding_theme_color" TEXT NOT NULL DEFAULT 'orange',
    "validator_password" TEXT,
    "subdomain" TEXT,
    "mp_access_token" TEXT,
    "cf_tunnel_token" TEXT,
    "updated_at" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "products" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "price" REAL NOT NULL,
    "width" REAL NOT NULL,
    "height" REAL NOT NULL,
    "sku" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'instant',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "updatedAt" DATETIME NOT NULL
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_orders" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "client" TEXT NOT NULL,
    "payment_method" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "payment_reference" TEXT,
    "order_number" INTEGER,
    "total" REAL NOT NULL,
    "items" TEXT NOT NULL,
    "files_copied" BOOLEAN NOT NULL DEFAULT false,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL
);
INSERT INTO "new_orders" ("client", "created_at", "files_copied", "id", "items", "payment_method", "payment_reference", "status", "total", "updated_at") SELECT "client", "created_at", "files_copied", "id", "items", "payment_method", "payment_reference", "status", "total", "updated_at" FROM "orders";
DROP TABLE "orders";
ALTER TABLE "new_orders" RENAME TO "orders";
CREATE INDEX "orders_created_at_idx" ON "orders"("created_at");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE UNIQUE INDEX "products_sku_key" ON "products"("sku");
