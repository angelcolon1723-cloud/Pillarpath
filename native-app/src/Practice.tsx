import { Garden } from "@/components/kiddo/game/garden/Garden";
import { useState } from "react";
import { PillarPlaza3D } from "@/components/kiddo/game/PillarPlaza3D";

export function Practice() {
  const [garden, setGarden] = useState(import.meta.env.VITE_GARDEN_APPROVAL === "1");
  const [playing, setPlaying] = useState(true);
  if (garden) return <Garden exit={() => setGarden(false)} />;
  if (playing) return <PillarPlaza3D practice onExit={() => setPlaying(false)} />;
  return (
    <main className="grid min-h-dvh place-content-center gap-5 bg-[#090822] px-8 text-center text-white">
      <h1 className="text-3xl font-bold">Pillar Plaza</h1>
      <button onClick={() => setGarden(true)}>Visit Reading Garden</button>
      <p>
        Offline practice · Your progress stays on this device. Practice cannot earn or spend Units.
      </p>
      <button className="rounded-full bg-violet-600 p-4 font-bold" onClick={() => setPlaying(true)}>
        Return to the plaza
      </button>
    </main>
  );
}
