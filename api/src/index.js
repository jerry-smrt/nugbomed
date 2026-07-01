import "dotenv/config";
import express from "express";
import cors from "cors";
import router from "./routes.js";

const PORT = process.env.PORT || 3001;

const app = express();
app.use(cors());
app.use(express.json());
app.use("/api", router);

app.get("/", (_req, res) => res.json({ name: "MediProof API", status: "ok" }));

app.listen(PORT, () => {
  console.log(`MediProof API sur http://localhost:${PORT}`);
});