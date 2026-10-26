# InventIQ upgrade setup

This upgrade extends the current MedPoint application. The existing pharmacy workspace, OTP flow, and staff POS remain in place. Database migrations are applied explicitly in the Supabase SQL Editor.

## Apply the database changes

1. In Supabase, make a database backup before changing the schema.
2. Open **SQL Editor** for the same Supabase project used by MedPoint.
3. Confirm that these existing scripts have already been applied, in order:
   - `SUPABASE_SETUP.sql`
   - `SUPABASE_CUSTOMER_AUTH.sql`
   - `SUPABASE_CUSTOMER_ORDERS.sql`
4. Open `SUPABASE_INVENTIQ_MIGRATION.sql`, paste the whole file into a new SQL Editor query, and run it once.
5. Review the SQL Editor result for errors. If the migration reports an error, stop and share that exact message before retrying; do not rerun a partially applied migration blindly.
6. Run `SUPABASE_SUPPLIERS_MIGRATION.sql` in a new query to enable the business-specific Suppliers page.
7. Run `SUPABASE_UNIFIED_MARKETPLACE_MIGRATION.sql` to enable atomic checkout across the three storefront departments.
8. Keep the existing Supabase project URL and publishable key in the Vercel Environment Variables. Do not put service-role, Twilio, or payment secrets in the frontend.
9. Redeploy the Vercel project after the migrations and frontend update are both ready.

The migration adds business profiles and a shared product catalog, backfills existing pharmacy workspaces as Medical businesses, and adds business-scoped order and in-store sale records. Existing workspace snapshots and their records are not deleted. It replaces the previous one-public-shop restriction with per-business shop enablement. It does not alter Twilio credentials or the existing MedPoint POS payment component.

## Use InventIQ

- Open `/staff` and sign in with the existing staff account. Choose **All stock** to view products across the Medical, Grocery, and Clothing businesses you belong to; use **Manage** on a row to open that business's full workspace.
- The owner can select **+ Add business**, enter a name and choose Clothing, Grocery, or Medical.
- Use the business selector to switch between workspaces. Each business has its own staff invite code; share only that business's code with its staff.
- Clothing and Grocery owners/managers can add products in **Inventory**. Staff can use **Billing**. Their sales and stock changes are checked and saved by Supabase functions.
- Owners, managers, and pharmacists can add, edit, archive, and restore supplier contacts in **Suppliers**. Other workspace members can view supplier records.
- Open **Customer orders** and enable the online shop to publish that business.
- Customers visit `/` or `/marketplace` to browse one combined shop with Medical, Grocery, and Clothing sections, one basket, and one checkout. Department orders are routed to their own staff workspace; `/shop/<business-slug>` remains available for a single-department shop. Customer OTP uses the existing Supabase Phone Auth/Twilio configuration.

## Current checkout behavior

Online checkout remains an OTP-verified **order request**. A multi-department basket creates a separate order for each shop inside one database transaction, so all department orders succeed or none are created. Staff confirm availability and final pricing. It does not charge a card or UPI payment, reserve stock, or guarantee fulfillment. The current staff POS payment flow is preserved. Do not advertise online payment as available until a verified payment-provider flow is implemented.

## Notes

- The frontend cannot verify Supabase RLS behavior by itself; after applying the migration, check that one business's staff cannot read another business's inventory or sales.
- The migration adds a separate business product catalog for Clothing and Grocery. The existing Medical workspace snapshot stays the source of truth for its batch-aware inventory; its public catalog is mirrored by the new sync function.
- A newly created Medical workspace requires the existing MedPoint setup screen. Clothing/Grocery businesses use the new catalog screens.
