import express from "express";
import { createServer as createViteServer } from "vite";
import { createClient } from "@supabase/supabase-js";
import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";
import { startOfWeek, startOfMonth, startOfDay, format, parseISO, subDays, isWithinInterval } from "date-fns";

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

  app.get("/api/projected-expenses", async (req, res) => {
    try {
      const { data, error } = await getSupabase()
        .from("projected_expenses")
        .select("*")
        .order("created_at", { ascending: true });
      
      if (error) return res.status(500).json({ error: error.message });
      res.json(data);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post("/api/projected-expenses", async (req, res) => {
    const { name, link, price } = req.body;
    try {
      const { data, error } = await getSupabase()
        .from("projected_expenses")
        .insert([{ name, link, price }])
        .select()
        .single();
      
      if (error) return res.status(400).json({ error: error.message });
      res.json(data);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.delete("/api/projected-expenses/:id", async (req, res) => {
    const { id } = req.params;
    try {
      const { error } = await getSupabase()
        .from("projected_expenses")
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
        .select("type, amount, member_id, date, members(name)");

      if (tError) throw tError;

      const { data: members, error: mError } = await supabase
        .from("members")
        .select("id, name");

      if (mError) throw mError;

      let totalContributions = 0;
      let totalExpenses = 0;
      const memberStatsMap: Record<string, number> = {};
      const dailyTrendMap: Record<string, number> = {};
      const weeklyTrendMap: Record<string, number> = {};
      const monthlyTrendMap: Record<string, number> = {};
      const memberDailyMap: Record<string, Record<string, number>> = {}; // { date: { memberName: amount } }

      // Initialize member stats
      members.forEach(m => {
        memberStatsMap[m.name] = 0;
      });

      transactions.forEach((t: any) => {
        const amount = Number(t.amount);
        if (t.type === 'contribution') {
          totalContributions += amount;
          const memberName = t.members?.name || 'Unknown';
          
          memberStatsMap[memberName] = (memberStatsMap[memberName] || 0) + amount;

          if (t.date) {
            const dateObj = parseISO(t.date);
            
            // Daily Trend
            const dayKey = format(dateObj, 'MMM dd');
            dailyTrendMap[dayKey] = (dailyTrendMap[dayKey] || 0) + amount;

            // Weekly Trend
            const weekStart = startOfWeek(dateObj, { weekStartsOn: 1 });
            const weekKey = format(weekStart, 'MMM dd');
            weeklyTrendMap[weekKey] = (weeklyTrendMap[weekKey] || 0) + amount;

            // Monthly Trend
            const monthStart = startOfMonth(dateObj);
            const monthKey = format(monthStart, 'MMM yyyy');
            monthlyTrendMap[monthKey] = (monthlyTrendMap[monthKey] || 0) + amount;

            // Member Daily Stats (for stacked bar chart)
            if (!memberDailyMap[dayKey]) memberDailyMap[dayKey] = {};
            memberDailyMap[dayKey][memberName] = (memberDailyMap[dayKey][memberName] || 0) + amount;
          }
        } else {
          totalExpenses += amount;
        }
      });

      const memberStats = Object.entries(memberStatsMap).map(([name, total_contribution]) => ({
        name,
        total_contribution
      }));

      const dailyTrend = Object.entries(dailyTrendMap)
        .map(([date, amount]) => ({ date, amount, rawDate: parseISO(transactions.find(t => format(parseISO(t.date), 'MMM dd') === date)?.date || '') }))
        .sort((a, b) => a.rawDate.getTime() - b.rawDate.getTime())
        .map(({ date, amount }) => ({ date, amount }));

      const weeklyTrend = Object.entries(weeklyTrendMap)
        .map(([week, amount]) => ({ week, amount, rawDate: parseISO(transactions.find(t => format(startOfWeek(parseISO(t.date), { weekStartsOn: 1 }), 'MMM dd') === week)?.date || '') }))
        .sort((a, b) => a.rawDate.getTime() - b.rawDate.getTime())
        .map(({ week, amount }) => ({ week, amount }));

      const monthlyTrend = Object.entries(monthlyTrendMap)
        .map(([month, amount]) => ({ month, amount, rawDate: parseISO(transactions.find(t => format(startOfMonth(parseISO(t.date)), 'MMM yyyy') === month)?.date || '') }))
        .sort((a, b) => a.rawDate.getTime() - b.rawDate.getTime())
        .map(({ month, amount }) => ({ month, amount }));
      
      const memberDailyStats = Object.entries(memberDailyMap)
        .map(([date, memberAmounts]) => ({
          date,
          ...memberAmounts,
          rawDate: parseISO(transactions.find(t => format(parseISO(t.date), 'MMM dd') === date)?.date || '')
        }))
        .sort((a, b) => a.rawDate.getTime() - b.rawDate.getTime())
        .map(({ rawDate, ...rest }) => rest);

      res.json({
        totalContributions,
        totalExpenses,
        balance: totalContributions - totalExpenses,
        memberStats,
        dailyTrend,
        weeklyTrend,
        monthlyTrend,
        memberDailyStats,
        monthlyGoal: 50000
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
