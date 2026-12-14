export type Weather = "clear" | "cloudy" | "rain";
const targets = { clear: [0.12, 0, 0.18], cloudy: [0.78, 0, 0.38], rain: [0.95, 0.75, 0.58] } as const;
export class LivingEnvironment {
  private hour = 10;
  private cloud = 0.12;
  private rain = 0;
  private wind = 0.18;
  private weather: Weather = "clear";
  setWeather(weather: Weather) {
    if (Object.prototype.hasOwnProperty.call(targets, weather)) this.weather = weather;
  }
  step(dt: number, reducedMotion = false) {
    const seconds = Number.isFinite(dt) ? Math.min(0.1, Math.max(0, dt)) : 0;
    this.hour = (this.hour + seconds / 120) % 24;
    const [cloud, rain, wind] = targets[this.weather];
    const mix = -Math.expm1(-seconds / 12);
    this.cloud += (cloud - this.cloud) * mix;
    this.rain += (rain - this.rain) * mix;
    this.wind += (wind - this.wind) * mix;
    const daylight = Math.max(0, Math.sin((this.hour - 6) * Math.PI / 12));
    return {
      hour: this.hour, daylight, cloud: this.cloud,
      ambientLight: 0.28 + daylight * (0.72 - this.cloud * 0.35),
      rain: this.rain, wind: this.wind,
      vegetationMotion: reducedMotion ? 0 : this.wind,
      particleIntensity: reducedMotion ? 0 : this.rain,
    };
  }
}
