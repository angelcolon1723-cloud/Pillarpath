export const activities = {
  "Chore Village": ["collect-watering-can", "water-plant", "return-tool"],
  "Vault Mountain": ["inspect-budget", "allocate-savings", "review-balance"],
  "Studio Island": ["select-material", "build-prototype", "test-prototype"],
  "Market Harbor": ["inspect-cost", "calculate-price", "review-profit"],
  "Learning Lagoon": ["identify-litter", "sort-litter", "review-habitat"],
  "Showcase Gallery": ["select-project", "credit-contributors", "display-project"],
  "Give Grove": ["identify-need", "offer-help", "respect-choice"],
  "Academy of Tomorrow": ["set-control", "change-light", "compare-results"],
} as const;
export type ActivityWorld = keyof typeof activities;
export class PracticeActivity {
  private index = 0;
  constructor(readonly world: ActivityWorld) {
    if (!Object.prototype.hasOwnProperty.call(activities, world)) throw new Error("Unknown practice world");
  }
  state() {
    const steps: readonly string[] = activities[this.world];
    return { next: steps[this.index] ?? null, completed: this.index === steps.length,
      progress: this.index, total: steps.length, practice: true as const, units: 0 as const };
  }
  perform(action: string, reachable: boolean) {
    const before = this.state();
    if (!reachable || before.completed || action !== before.next) return { accepted: false, ...before };
    this.index++;
    return { accepted: true, ...this.state() };
  }
  reset() { this.index = 0; return this.state(); }
}
