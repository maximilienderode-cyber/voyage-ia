// Current weather from Open-Meteo (free, no API key).

export type Weather = { label: string; temperature: number; rainy: boolean };

function labelFor(code: number, en: boolean): string {
  if (code === 0) return en ? "clear sky" : "ciel dégagé";
  if (code <= 3) return en ? "cloudy" : "nuageux";
  if (code <= 48) return en ? "fog" : "brouillard";
  if (code <= 67) return en ? "rain" : "pluie";
  if (code <= 77) return en ? "snow" : "neige";
  if (code <= 82) return en ? "showers" : "averses";
  return en ? "thunderstorm" : "orage";
}

export async function fetchWeather(lat: number, lon: number, lang = "fr"): Promise<Weather | null> {
  try {
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
      `&current=temperature_2m,precipitation,weather_code`;
    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      current?: { temperature_2m: number; precipitation: number; weather_code: number };
    };
    const c = json.current;
    if (!c) return null;
    return {
      label: labelFor(c.weather_code, lang.startsWith("en")),
      temperature: Math.round(c.temperature_2m),
      rainy: c.precipitation > 0 || (c.weather_code >= 51 && c.weather_code <= 99),
    };
  } catch {
    return null; // weather is a nice-to-have: never block the answer on it
  }
}
