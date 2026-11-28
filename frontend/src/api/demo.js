import api from "./client";

export async function playCity(city) {
  const { data } = await api.post("/api/demo/play", { city });
  sessionStorage.setItem("horntrack_demo_id", data.arduinoId);
  sessionStorage.setItem("horntrack_demo_token", data.token);
  return "/dashboard/" + encodeURIComponent(data.arduinoId);
}
export const cities = [
  ["mumbai", "Mumbai", "India"],
  ["london", "London", "United Kingdom"],
  ["tokyo", "Tokyo", "Japan"],
  ["hamburg", "Hamburg", "Germany"],
  ["nairobi", "Nairobi", "Kenya"],
  ["sydney", "Sydney", "Australia"],
  ["bogota", "Bogotá", "Colombia"],
];
export const cityLabel = (id) => cities.find(([key]) => key === id)?.[1];
