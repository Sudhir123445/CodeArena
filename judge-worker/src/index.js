const express = require('express');
const routes = require('./routes');

const app = express();
const PORT = process.env.PORT || 5001;

app.use(express.json({ limit: '8mb' }));

// Health check
app.get('/health', (req, res) => {
  res.status(200).json({ status: 'Worker is healthy' });
});

app.use('/', routes);

app.listen(PORT, () => {
  console.log(`🚀 Judge Worker running on http://localhost:${PORT}`);
});
