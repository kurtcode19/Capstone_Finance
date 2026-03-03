import express from "express";
import { createServer as createViteServer } from "vite";
import { createClient } from "@supabase/supabase-js";
import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Supabase Configuration
let supabaseClient: any = null;

function getSupabase() {
  if (!supabaseClient) {
    const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
    const supabaseAnonKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY;

    if (!supabaseUrl || !supabaseAnonKey) {
      throw new Error("SUPABASE_URL and SUPABASE_ANON_KEY (or VITE_ equivalents) are required. Please add them to your environment variables.");
    }
    supabaseClient = createClient(supabaseUrl, supabaseAnonKey);
  }
  return supabaseClient;
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // API Routes
  app.get("/api/members", async (req, res) => {
    try {
      const { data, error } = await getSupabase()
        .from("members")
        .select("*")
        .order("name");
      
      if (error) return res.status(500).json({ error: error.message });
      res.json(data);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post("/api/members", async (req, res) => {
    const { name } = req.body;
    try {
      const { data, error } = await getSupabase()
        .from("members")
        .insert([{ name }])
        .select()
        .single();
      
      if (error) return res.status(400).json({ error: error.message });
      res.json(data);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.delete("/api/members/:id", async (req, res) => {
    const { id } = req.params;
    try {
      const supabase = getSupabase();
      await supabase
        .from("transactions")
        .update({ member_id: null })
        .eq("member_id", id);

      const { error } = await supabase
        .from("members")
        .delete()
        .eq("id", id);
      
      if (error) throw error;
      res.json({ success: true });
    } catch (err: any) {
      console.error("Delete member error:", err);
      res.status(500).json({ error: err.message });
    }
  });

  app.get("/api/transactions", async (req, res) => {
    try {
      const { data, error } = await getSupabase()
        .from("transactions")
        .select(`
          *,
          members (
            name
          )
        `)
        .order("date", { ascending: false });
      
      if (error) return res.status(500).json({ error: error.message });

      const transactions = data.map((t: any) => ({
        ...t,
        member_name: t.members?.name || null
      }));

      res.json(transactions);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post("/api/transactions", async (req, res) => {
    const { member_id, type, amount, category, date, description, created_by_email } = req.body;
    try {
      const { data, error } = await getSupabase()
        .from("transactions")
        .insert([{ 
          member_id: member_id || null, 
          type, 
          amount, 
          category, 
          date, 
          description,
          created_by_email
        }])
        .select()
        .single();
      
      if (error) return res.status(400).json({ error: error.message });
      res.json(data);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.delete("/api/transactions/:id", async (req, res) => {
    const { id } = req.params;
    try {
      const { error } = await getSupabase()
        .from("transactions")
        .delete()
        .eq("id", id);
      
      if (error) return res.status(500).json({ error: error.message });
      res.json({ success: true });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.get("/api/stats", async (req, res) => {
    try {
      const supabase = getSupabase();
      const { data: transactions, error: tError } = await supabase
        .from("transactions")
        .select("type, amount, member_id, members(name)");

      if (tError) throw tError;

      const { data: members, error: mError } = await supabase
        .from("members")
        .select("id, name");

      if (mError) throw mError;

      let totalContributions = 0;
      let totalExpenses = 0;
      const memberStatsMap: Record<string, number> = {};

      // Initialize member stats
      members.forEach(m => {
        memberStatsMap[m.name] = 0;
      });

      transactions.forEach((t: any) => {
        if (t.type === 'contribution') {
          totalContributions += Number(t.amount);
          if (t.members?.name) {
            memberStatsMap[t.members.name] = (memberStatsMap[t.members.name] || 0) + Number(t.amount);
          }
        } else {
          totalExpenses += Number(t.amount);
        }
      });

      const memberStats = Object.entries(memberStatsMap).map(([name, total_contribution]) => ({
        name,
        total_contribution
      }));

      res.json({
        totalContributions,
        totalExpenses,
        balance: totalContributions - totalExpenses,
        memberStats
      });
    } catch (err: any) {
      console.error("Stats error:", err);
      res.status(500).json({ error: err.message });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, "dist")));
    app.get("*", (req, res) => {
      res.sendFile(path.join(__dirname, "dist", "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
