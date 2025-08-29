
import express from "express";
import { checkAuth } from "./middleware/auth.js";
import kbRoutes from './routes/kb.js';
import cors from "cors";
import dotenv from 'dotenv';

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

app.use('/api/kb', checkAuth, kbRoutes);


const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
