import React from "react";
import { Composition } from "remotion";
import { OfAllTheStars } from "./reels/OfAllTheStars";
import { OneFlower } from "./reels/OneFlower";
import { Solitude } from "./reels/Solitude";
import { MorningChai } from "./reels/MorningChai";
import { Eyes } from "./reels/Eyes";

// Every Reel is 1080x1920, 30 fps, 15 s (450 frames). Add new ones at the bottom.
const reel = { durationInFrames: 450, fps: 30, width: 1080, height: 1920 };

export const RemotionRoot: React.FC = () => (
  <>
    <Composition id="OfAllTheStars" component={OfAllTheStars} {...reel} />
    <Composition id="OneFlower" component={OneFlower} {...reel} />
    <Composition id="Solitude" component={Solitude} {...reel} />
    <Composition id="MorningChai" component={MorningChai} {...reel} />
    <Composition id="Eyes" component={Eyes} {...reel} />
  </>
);
