import { activities, type ActivityWorld } from "../practiceActivities.ts";
export const lands = Object.keys(activities) as ActivityWorld[];
export const themes: Record<ActivityWorld, [string, string, string, string]> = {
  "Chore Village": ["#5c4334", "Bring the watering can", "Water the roots", "Put the can away"],
  "Vault Mountain": [
    "#223953",
    "Read the 12 Unit budget",
    "Set aside 8 Units",
    "Check the remaining 4 Units",
  ],
  "Studio Island": [
    "#68406a",
    "Choose a sheet of paper",
    "Fold the paper into a bridge",
    "Test its strength",
  ],
  "Market Harbor": [
    "#054b5b",
    "Check the cost to make one item",
    "Set the pretend price",
    "Subtract cost from price",
  ],
  "Learning Lagoon": [
    "#135678",
    "Spot a discarded bottle",
    "Choose the recycling bin",
    "Check the water’s edge",
  ],
  "Showcase Gallery": [
    "#63343e",
    "Pick a shared project",
    "Credit both artists",
    "Hang the finished work",
  ],
  "Give Grove": [
    "#215332",
    "Notice who might need help",
    "Ask if help is welcome",
    "Respect the answer",
  ],
  "Academy of Tomorrow": [
    "#342960",
    "Set equal water and soil",
    "Compare light and shade",
    "Review the predicted results",
  ],
};
export function gate(world: ActivityWorld, saved: number, chores: number) {
  if (world === "Vault Mountain" && !(Number.isFinite(saved) && saved >= 50))
    return "Save 50 real-life Units";
  if (world === "Market Harbor" && !(Number.isFinite(chores) && chores >= 3))
    return "Complete 3 real-life chores";
  return "";
}
