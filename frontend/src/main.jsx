import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { AuthProvider } from './auth';
import { CartProvider } from './cart';
import { UIProvider } from './ui';
import './styles.css';

createRoot(document.getElementById('root')).render(
  <BrowserRouter>
    <UIProvider>
      <AuthProvider>
        <CartProvider>
          <App />
        </CartProvider>
      </AuthProvider>
    </UIProvider>
  </BrowserRouter>
);
