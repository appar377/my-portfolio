// No credentials or visitor data are retained here. Concurrent requests to
// a warm function share one SMTP check. The timer also bounds DNS stalls.
export function createMailReadiness(now = Date.now, timeoutMs = 7_500) {
  let validUntil = 0;
  let available = false;
  let checking: Promise<boolean> | undefined;
  let generation = 0;

  function remember(ok: boolean) {
    generation++;
    available = ok;
    validUntil = now() + (ok ? 15 * 60_000 : 2 * 60_000);
  }

  async function check(verify: () => Promise<boolean>, onFailure: (error: unknown) => void) {
    if (now() < validUntil) return available;
    if (checking) return checking;

    const started = generation;
    const run = async () => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        const timeout = new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error("Readiness timeout")), timeoutMs);
        });
        const ok = await Promise.race([verify(), timeout]);
        if (generation === started) remember(ok);
      } catch (error) {
        if (generation === started) {
          remember(false);
          onFailure(error);
        }
      } finally {
        clearTimeout(timer);
      }
      return available;
    };
    checking = run().finally(() => { checking = undefined; });
    return checking;
  }
  return { check, remember };
}

// Map to fixed labels only. Never emit the original error message or response.
export function mailFailure(error: unknown) {
  const code = typeof error === "object" && error !== null && "code" in error ? error.code : null;
  switch (code) {
    case "EAUTH": return "authentication";
    case "EDNS":
    case "ECONNECTION":
    case "ESOCKET":
    case "ETIMEDOUT": return "connection";
    case "EENVELOPE":
    case "EMESSAGE": return "rejected";
    default: return "unconfirmed";
  }
}
