// server.js
const express = require('express');
const fs = require('fs').promises;
const path = require('path');

const app = express();
app.use(express.json());

const DATA_FILE = path.join(__dirname, 'products.json');

// Helper: read products file (creates file if missing or corrupted)
async function readProducts() {
  try {
    const text = await fs.readFile(DATA_FILE, 'utf8');
    try {
      const data = JSON.parse(text);
      if (!Array.isArray(data)) throw new Error('Data not an array');
      return data;
    } catch (err) {
      console.warn('products.json corrupted or invalid JSON — resetting to []');
      await fs.writeFile(DATA_FILE, '[]', 'utf8');
      return [];
    }
  } catch (err) {
    // File doesn't exist — create it
    if (err.code === 'ENOENT') {
      await fs.writeFile(DATA_FILE, '[]', 'utf8');
      return [];
    }
    throw err;
  }
}

// Helper: write products file
async function writeProducts(products) {
  await fs.writeFile(DATA_FILE, JSON.stringify(products, null, 2), 'utf8');
}

// Validation helpers
function validateProductPayload(payload, requireAllFields = true) {
  const errors = [];
  if (requireAllFields || payload.name !== undefined) {
    if (typeof payload.name !== 'string' || payload.name.trim() === '') {
      errors.push('name must be a non-empty string');
    }
  }
  if (requireAllFields || payload.price !== undefined) {
    if (typeof payload.price !== 'number' || Number.isNaN(payload.price) || payload.price < 0) {
      errors.push('price must be a non-negative number');
    }
  }
  if (requireAllFields || payload.inStock !== undefined) {
    if (typeof payload.inStock !== 'boolean') {
      errors.push('inStock must be a boolean');
    }
  }
  return errors;
}

// GET /products -> return all products
app.get('/products', async (req, res) => {
  try {
    const products = await readProducts();
    res.json(products);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to read products' });
  }
});

// Bonus: GET /products/instock -> only products with inStock true
app.get('/products/instock', async (req, res) => {
  try {
    const products = await readProducts();
    const instock = products.filter(p => p.inStock === true);
    res.json(instock);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to read products' });
  }
});

// POST /products -> create new product with auto-increment id
app.post('/products', async (req, res) => {
  try {
    const payload = req.body;
    const errors = validateProductPayload(payload, true);
    if (errors.length) return res.status(400).json({ errors });

    const products = await readProducts();
    const maxId = products.reduce((m, p) => Math.max(m, p.id || 0), 0);
    const newProduct = {
      id: maxId + 1,
      name: payload.name.trim(),
      price: payload.price,
      inStock: payload.inStock
    };
    products.push(newProduct);
    await writeProducts(products);
    res.status(201).json(newProduct);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to create product' });
  }
});

// PUT /products/:id -> update existing product (partial updates allowed)
app.put('/products/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'Invalid id' });

    const payload = req.body;
    // At least one known field must be present
    if (payload.name === undefined && payload.price === undefined && payload.inStock === undefined) {
      return res.status(400).json({ error: 'At least one of name, price, inStock must be provided' });
    }
    const errors = validateProductPayload(payload, false);
    if (errors.length) return res.status(400).json({ errors });

    const products = await readProducts();
    const idx = products.findIndex(p => p.id === id);
    if (idx === -1) return res.status(404).json({ error: 'Product not found' });

    // Update fields provided
    if (payload.name !== undefined) products[idx].name = payload.name.trim();
    if (payload.price !== undefined) products[idx].price = payload.price;
    if (payload.inStock !== undefined) products[idx].inStock = payload.inStock;

    await writeProducts(products);
    res.json(products[idx]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to update product' });
  }
});

// DELETE /products/:id -> remove product
app.delete('/products/:id', async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ error: 'Invalid id' });

    const products = await readProducts();
    const idx = products.findIndex(p => p.id === id);
    if (idx === -1) return res.status(404).json({ error: 'Product not found' });

    products.splice(idx, 1);
    await writeProducts(products);
    res.json({ message: 'Product deleted successfully' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to delete product' });
  }
});

// Start server
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
