import { useState } from "react";
import { PillarPlaza3D } from "@/components/kiddo/game/PillarPlaza3D";

export function Practice() {
  const [playing, setPlaying] = useState(true);
  if (playing) return <PillarPlaza3D practice onExit={() => setPlaying(false)} />;
  return (
    <main className="grid min-h-dvh place-content-center gap-5 bg-[#090822] px-8 text-center text-white">
      <h1 className="text-3xl font-bold">Pillar Plaza</h1>
      <p>
        Offline practice · Your progress stays on this device. Practice cannot earn or spend Units.
      </p>
      <button className="rounded-full bg-violet-600 p-4 font-bold" onClick={() => setPlaying(true)}>
        Return to the plaza
      </button>
    </main>
  );
}
