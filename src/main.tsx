import React from 'react'
import ReactDOM from 'react-dom/client'
import { StaffWorkspace } from './components/StaffWorkspace.tsx'
import { BusinessShop } from './components/BusinessShop.tsx'
import { CustomerShop } from './components/CustomerShop.tsx'
import './assets/index.css'
import './assets/shop-overrides.css'

const path = window.location.pathname;
const shopMatch = path.match(/^\/shop\/([^/]+)\/?$/);
if (path === '/') window.location.replace('/shop');
if (path === '/shop' || path === '/shop/') {
  document.title = 'MedPoint — Smart Medical & Pharmacy Inventory System';
}
const page = path === '/staff' || path.startsWith('/staff/')
  ? <StaffWorkspace />
  : path === '/shop' || path === '/shop/'
    ? <CustomerShop />
  : shopMatch
    ? <BusinessShop slug={decodeURIComponent(shopMatch[1])} />
    : <div className="p-10 text-center text-slate-600">Page not found</div>;

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>{page}</React.StrictMode>,
)
