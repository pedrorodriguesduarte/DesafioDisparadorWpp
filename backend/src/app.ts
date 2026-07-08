import express from 'express';
import cors from 'cors';
import apiRoutes from './routes/api';

const app = express();

// Middlewares
app.use(cors({
  origin: '*', // Allow all origins for local testing, can be restricted if needed
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));

// Increase JSON limit to handle large CSV payloads during contact imports
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ limit: '10mb', extended: true }));

// Routing API
app.use('/api', apiRoutes);

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({ status: 'OK', timestamp: new Date() });
});

export default app;
