import type { Config } from "@netlify/functions";
import { getStore } from "@netlify/blobs";

const APPS_SCRIPT_URL =
  "https://script.google.com/macros/s/AKfycbyhKiGC0ZzG2KpOc-TRoOih2qXUTsG2ckWi98Blyc1j0Fma_R0ec5QcAoysElUBvCo/exec";

const INCOME_POTENTIAL_BY_MONTH: Record<string, number> = {
  "2026-09": 29394000,
};

export default async (request: Request) => {
  if (request.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: corsHeaders(),
    });
  }
  if (request.method === "POST") {
    try {
      const payload = await request.json();
      if (payload.action !== "setWorkingDays") return json({ ok: false, error: "Acción inválida." }, 400);
      const month = String(payload.month || "");
      const days = Number(payload.days);
      if (!/^\d{4}-\d{2}$/.test(month) || !Number.isInteger(days) || days < 1 || days > 31)
        return json({ ok: false, error: "Cantidad de días inválida." }, 400);
      const verify = new URL(APPS_SCRIPT_URL);
      verify.search = new URLSearchParams({ action: "adminDashboard", token: String(payload.token || ""), month }).toString();
      const auth = await fetch(verify).then((r) => r.json());
      if (!auth.ok) return json({ ok: false, error: "La sesión de supervisor venció." }, 401);
      await getStore({ name: "bruner-settings", consistency: "strong" }).setJSON("working-days/" + month, { days });
      return json({ ok: true, days });
    } catch {
      return json({ ok: false, error: "No se pudo guardar la cantidad de días." }, 500);
    }
  }
  if (request.method !== "GET") {
    return json({ ok: false, error: "Método no permitido." }, 405);
  }

  try {
    const incoming = new URL(request.url);
    incoming.searchParams.delete("callback");
    incoming.searchParams.delete("_");
    const action = incoming.searchParams.get("action") || "";
    let sharedStore: ReturnType<typeof getStore> | null = null;
    try {
      sharedStore = getStore({ name: "bruner-settings", consistency: "strong" });
    } catch {
      // El caché es una optimización: nunca debe dejar los paneles sin acceso.
    }
    if (action === "annualDashboard") {
      return annualDashboard(incoming, sharedStore);
    }
    if (sharedStore && action === "partnerDashboard" && incoming.searchParams.get("refresh") !== "1" && incoming.searchParams.get("incomeRefresh") !== "1") {
      const token = incoming.searchParams.get("token") || "";
      const month = incoming.searchParams.get("month") || "";
      let session: { expiresAt?: number } | null = null;
      let cached: { savedAt?: number; data?: Record<string, unknown> } | null = null;
      try {
        session = token ? await sharedStore.get("management-sessions/" + token, { type: "json" }) as { expiresAt?: number } | null : null;
        cached = month && Number(session?.expiresAt) > Date.now()
          ? await sharedStore.get("management-dashboard/" + month, { type: "json" }) as { savedAt?: number; data?: Record<string, unknown> } | null
          : null;
      } catch {
        // Si Netlify Blobs falla, se consulta Apps Script directamente.
      }
      if (cached?.data && Date.now() - Number(cached.savedAt || 0) < 120000) {
        let setting: { days?: number } | null = null;
        try {
          setting = await sharedStore.get("working-days/" + month, { type: "json" }) as { days?: number } | null;
        } catch {
          // El valor personalizado es opcional.
        }
        const incomePotential = INCOME_POTENTIAL_BY_MONTH[month] || 0;
        return json({
          ...cached.data,
          workingDaysOverride: setting?.days || 0,
          incomePotential,
          income: { ...((cached.data.income as Record<string, unknown>) || {}), potential: incomePotential },
        });
      }
    }
    const target = new URL(APPS_SCRIPT_URL);
    incoming.searchParams.forEach((value, key) => target.searchParams.set(key, value));

    const response = await fetch(target, {
      redirect: "follow",
      headers: { Accept: "application/json" },
    });
    const body = await response.text();
    if (!response.ok) throw new Error(`Google respondió ${response.status}`);
    const parsed = JSON.parse(body);
    if (parsed.ok && action === "adminLogin" && parsed.token && sharedStore) {
      try {
        await sharedStore.setJSON("management-sessions/" + parsed.token, { expiresAt: Date.now() + 21600000 });
      } catch {
        // El inicio de sesión debe funcionar aunque el caché temporal no esté disponible.
      }
    }
    if (parsed.ok && action === "partnerDashboard" && parsed.month && sharedStore) {
      try {
        await sharedStore.setJSON("management-dashboard/" + parsed.month, { savedAt: Date.now(), data: parsed });
      } catch {
        // La respuesta en vivo sigue siendo válida sin caché.
      }
    }
    if (parsed.ok && ["myDashboard", "adminDashboard", "partnerDashboard"].includes(incoming.searchParams.get("action") || "")) {
      const month = String(parsed.month || incoming.searchParams.get("month") || "");
      let setting: { days?: number } | null = null;
      try {
        setting = month ? await getStore({ name: "bruner-settings", consistency: "strong" }).get("working-days/" + month, { type: "json" }) as { days?: number } | null : null;
      } catch {
        // Mantener el panel operativo con el calendario calculado.
      }
      parsed.workingDaysOverride = setting?.days || 0;
      if (action === "partnerDashboard") {
        parsed.incomePotential = INCOME_POTENTIAL_BY_MONTH[month] || 0;
        parsed.income = { ...(parsed.income || {}), potential: parsed.incomePotential };
      }
    }
    return new Response(JSON.stringify(parsed), {
      status: 200,
      headers: { ...corsHeaders(), "Content-Type": "application/json; charset=utf-8" },
    });
  } catch (error) {
    return json(
      { ok: false, error: "No se pudo consultar el backend de Bruner." },
      502,
    );
  }
};

export const config: Config = { path: "/api/bruner" };

function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Cache-Control": "no-store",
  };
}

function json(value: unknown, status = 200) {
  return new Response(JSON.stringify(value), {
    status,
    headers: { ...corsHeaders(), "Content-Type": "application/json; charset=utf-8" },
  });
}

type DashboardData = Record<string, unknown>;
type DashboardCache = { savedAt?: number; data?: DashboardData };

async function annualDashboard(incoming: URL, store: ReturnType<typeof getStore> | null) {
  const token = incoming.searchParams.get("token") || "";
  const year = incoming.searchParams.get("year") || "";
  const requested = (incoming.searchParams.get("months") || "")
    .split(",")
    .map((month) => month.trim())
    .filter((month) => /^\d{4}-\d{2}$/.test(month) && month.startsWith(year + "-"));
  const months = [...new Set(requested)].sort();
  if (!token || !/^\d{4}$/.test(year) || !months.length || months.length > 12) {
    return json({ ok: false, error: "Período anual inválido." }, 400);
  }

  let sessionValid = false;
  if (store) {
    try {
      const session = await store.get("management-sessions/" + token, { type: "json" }) as { expiresAt?: number } | null;
      sessionValid = Number(session?.expiresAt) > Date.now();
    } catch {
      // Sin sesión compartida se valida cada consulta contra Apps Script.
    }
  }

  const latestMonth = months[months.length - 1];
  const forceLatest = incoming.searchParams.get("refresh") === "1";
  const results: Array<DashboardData | null> = new Array(months.length).fill(null);
  const missing: string[] = [];
  let cursor = 0;

  const worker = async () => {
    while (cursor < months.length) {
      const index = cursor++;
      const month = months[index];
      try {
        let cached: DashboardCache | null = null;
        if (store && sessionValid) {
          try {
            cached = await store.get("management-dashboard/" + month, { type: "json" }) as DashboardCache | null;
          } catch {
            // Si el caché puntual falla, se consulta la fuente.
          }
        }
        const historical = month < latestMonth;
        const cacheFresh = cached?.data && (historical || (!forceLatest && Date.now() - Number(cached.savedAt || 0) < 300000));
        const data = cacheFresh ? cached!.data! : await fetchPartnerDashboard(token, month);
        if (!cacheFresh && store) {
          try {
            await store.setJSON("management-dashboard/" + month, { savedAt: Date.now(), data });
          } catch {
            // La respuesta sigue siendo válida aunque no se pueda guardar.
          }
        }
        results[index] = slimAnnualMonth(data, month);
      } catch {
        missing.push(month);
      }
    }
  };

  await Promise.all(Array.from({ length: Math.min(2, months.length) }, () => worker()));
  const available = results.filter((item): item is DashboardData => Boolean(item));
  if (!available.length) {
    return json({ ok: false, error: "No se pudieron cargar los meses del resumen anual. Reintentá en unos segundos." }, 502);
  }
  return json({ ok: true, year, months: available, missing });
}

async function fetchPartnerDashboard(token: string, month: string): Promise<DashboardData> {
  const target = new URL(APPS_SCRIPT_URL);
  target.search = new URLSearchParams({ action: "partnerDashboard", token, month, refresh: "0" }).toString();
  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetch(target, { redirect: "follow", headers: { Accept: "application/json" } });
      const body = await response.text();
      if (!response.ok) throw new Error(`Google respondió ${response.status}`);
      const parsed = JSON.parse(body) as DashboardData;
      if (!parsed.ok) throw new Error(String(parsed.error || "Sesión inválida."));
      return parsed;
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError || new Error("No se pudo consultar el mes.");
}

function slimAnnualMonth(data: DashboardData, fallbackMonth: string): DashboardData {
  const income = data.income as { daily?: Array<{ amount?: number }> } | undefined;
  const incomeTotal = (income?.daily || []).reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
  return {
    month: String(data.month || fallbackMonth),
    sales: Number(data.sales) || 0,
    totalAmount: Number(data.totalAmount) || 0,
    scholarships: Number(data.scholarships) || 0,
    totalEnrolled: Number(data.totalEnrolled) || 0,
    courses: Array.isArray(data.courses) ? data.courses : [],
    incomeTotal,
  };
}
