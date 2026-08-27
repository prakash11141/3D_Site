"use client";

import { Canvas, useFrame } from "@react-three/fiber";
import { Environment, useGLTF } from "@react-three/drei";
import { useEffect, useRef } from "react";
import * as THREE from "three";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

// Classic "ball hitting the ground" easing: overshoots and rebounds
// with decreasing amplitude before settling at 1. Used to drive the
// model's fall so it bounces at the bottom instead of just stopping.
function easeOutBounce(x: number): number {
  const n1 = 7.5625;
  const d1 = 2.75;

  if (x < 1 / d1) {
    return n1 * x * x;
  } else if (x < 2 / d1) {
    const t = x - 1.5 / d1;
    return n1 * t * t + 0.75;
  } else if (x < 2.5 / d1) {
    const t = x - 2.25 / d1;
    return n1 * t * t + 0.9375;
  } else {
    const t = x - 2.625 / d1;
    return n1 * t * t + 0.984375;
  }
}

// One entry per content block. Add/remove stages here and the
// scroll math + rotation + fades all adapt automatically.
// type "rotate" = model holds a fixed Y rotation, showing that angle.
// type "fall"   = final stage: model tumbles to vertical and drops
//                 out of frame instead of holding a turntable angle.
type Stage = {
  type: "rotate" | "fall";
  rotation?: number;
  eyebrow: string;
  title: [string, string];
  body: string;
  align: "left" | "right" | "center";
  top: string;
  cta?: string;
};

const STAGES: Stage[] = [
  {
    type: "rotate" as const,
    rotation: 0,
    eyebrow: "Premium Fitness",
    title: ["Build Your", "Perfect Gym"],
    body: "Create a professional workout environment with premium fitness equipment designed for performance.",
    align: "left" as const,
    top: "25%",
  },
  {
    type: "rotate" as const,
    rotation: Math.PI / 2,
    eyebrow: "Premium Equipment",
    title: ["Everything", "You Need"],
    body: "Dumbbells, machines, benches and professional equipment for every type of training.",
    align: "right" as const,
    top: "40%",
  },
  {
    type: "rotate" as const,
    rotation: Math.PI,
    eyebrow: "Train Better",
    title: ["Designed", "For Results"],
    body: "Turn your training space into a powerful environment that keeps you motivated.",
    align: "left" as const,
    top: "65%",
  },
  {
    type: "rotate" as const,
    rotation: (3 * Math.PI) / 2,
    eyebrow: "Get Started",
    title: ["Your Gym.", "Your Way."],
    body: "",
    align: "right" as const,
    top: "85%",
    cta: "Explore Equipment",
  },
  {
    type: "fall" as const,
    eyebrow: "Ready When You Are",
    title: ["No More", "Excuses"],
    body: "Your gym, built and waiting. Everything you need to start training today.",
    align: "center" as const,
    top: "42%",
    cta: "Start Building",
  },
];

function Model({
  progressRef,
  introDoneRef,
  onIntroComplete,
}: {
  progressRef: React.MutableRefObject<number>;
  introDoneRef: React.MutableRefObject<boolean>;
  onIntroComplete: () => void;
}) {
  const { scene } = useGLTF("/models/gym.glb");
  const modelRef = useRef<THREE.Group>(null);

  // One-time entrance: drop from above the screen and bounce to rest
  // before any scroll-driven behavior is allowed to take over.
  useEffect(() => {
    if (!modelRef.current) return;

    modelRef.current.position.set(0, 9, 0);
    modelRef.current.rotation.set(0.5, 0.3, 0.2);
    modelRef.current.scale.setScalar(2);

    const tl = gsap.timeline({
      delay: 0.2,
      onComplete: () => {
        introDoneRef.current = true;
        onIntroComplete();
      },
    });

    tl.to(
      modelRef.current.position,
      {
        y: 0,
        duration: 1.6,
        ease: "bounce.out",
      },
      0,
    ).to(
      modelRef.current.rotation,
      {
        x: 0,
        y: 0,
        z: 0,
        duration: 1.1,
        ease: "power2.out",
      },
      0,
    );

    return () => {
      tl.kill();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Raw scroll progress can jump in chunky steps (fast wheel flicks,
  // trackpad inertia, etc). Smoothing it here — separately from the
  // per-property damping below — is what makes the whole scene feel
  // like it's gliding rather than reacting to scroll ticks.
  const smoothProgress = useRef(0);

  useFrame((state, delta) => {
    if (!modelRef.current) return;
    if (!introDoneRef.current) return; // entrance timeline owns the transform

    smoothProgress.current = THREE.MathUtils.damp(
      smoothProgress.current,
      progressRef.current,
      5,
      delta,
    );
    const progress = smoothProgress.current;
    const total = STAGES.length;

    // Which stage are we currently in (0..STAGES.length-1)
    const stageIndex = Math.min(total - 1, Math.floor(progress * total));
    const stage = STAGES[stageIndex];

    if (stage.type === "fall") {
      // Local progress within just this final band (0 -> 1)
      const bandStart = stageIndex / total;
      const bandWidth = 1 / total;
      const local = THREE.MathUtils.clamp(
        (progress - bandStart) / bandWidth,
        0,
        1,
      );

      // Vertical drop with a ground-bounce at the bottom, plus a
      // forward tumble that spins as it falls and settles once the
      // bounce finishes — no horizontal drift, purely straight down.
      const bounceT = easeOutBounce(local);
      const targetDrop = -bounceT * 8;
      const targetSpin = local * Math.PI * 3; // ~1.5 tumbles over the whole fall
      const targetScale = THREE.MathUtils.lerp(1, 0.7, local);

      modelRef.current.rotation.x = THREE.MathUtils.damp(
        modelRef.current.rotation.x,
        targetSpin,
        6,
        delta,
      );
      modelRef.current.position.y = THREE.MathUtils.damp(
        modelRef.current.position.y,
        targetDrop,
        7,
        delta,
      );
      modelRef.current.scale.setScalar(
        THREE.MathUtils.damp(
          modelRef.current.scale.x,
          targetScale * 2,
          6,
          delta,
        ),
      );
    } else {
      // Reset any fall state smoothly if scrolling back up
      modelRef.current.rotation.x = THREE.MathUtils.damp(
        modelRef.current.rotation.x,
        0,
        4,
        delta,
      );
      modelRef.current.scale.setScalar(
        THREE.MathUtils.damp(modelRef.current.scale.x, 2, 4, delta),
      );

      const targetRotation = stage.rotation ?? 0;
      modelRef.current.rotation.y = THREE.MathUtils.damp(
        modelRef.current.rotation.y,
        targetRotation,
        3.2,
        delta,
      );

      // Small floating animation
      modelRef.current.position.y = THREE.MathUtils.damp(
        modelRef.current.position.y,
        Math.sin(state.clock.elapsedTime * 1.5) * 0.08,
        5,
        delta,
      );
    }
  });

  return (
    <primitive ref={modelRef} object={scene} scale={2} position={[0, 9, 0]} />
  );
}

function Scene({
  progressRef,
  introDoneRef,
  onIntroComplete,
}: {
  progressRef: React.MutableRefObject<number>;
  introDoneRef: React.MutableRefObject<boolean>;
  onIntroComplete: () => void;
}) {
  return (
    <>
      <ambientLight intensity={1} />
      <directionalLight position={[5, 8, 5]} intensity={2} />
      <Environment preset="studio" />
      <Model
        progressRef={progressRef}
        introDoneRef={introDoneRef}
        onIntroComplete={onIntroComplete}
      />
    </>
  );
}

export default function Hero3D() {
  const sectionRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef(0);
  const contentRefs = useRef<Array<HTMLDivElement | null>>([]);
  const activeStageRef = useRef(-1);
  const introDoneRef = useRef(false);
  const syncContentToStageRef = useRef<(stageIndex: number) => void>(() => {});

  useEffect(() => {
    if (!sectionRef.current) return;

    const ctx = gsap.context(() => {
      // Reveals whichever stage matches the current scroll progress,
      // fading the previous one out. Shared by the scroll handler and
      // by the intro-complete callback (so it can jump straight to the
      // right stage if the user already scrolled during the entrance).
      syncContentToStageRef.current = (stageIndex: number) => {
        if (stageIndex === activeStageRef.current) return;
        const prevIndex = activeStageRef.current;
        activeStageRef.current = stageIndex;

        contentRefs.current.forEach((el, i) => {
          if (!el) return;

          if (i === stageIndex) {
            const enterFrom = stageIndex > prevIndex ? 20 : -20;
            gsap.fromTo(
              el,
              { opacity: 0, y: enterFrom, scale: 0.98 },
              {
                opacity: 1,
                y: 0,
                scale: 1,
                duration: 0.9,
                ease: "power3.out",
                overwrite: true,
              },
            );
          } else if (i === prevIndex || el.style.opacity !== "0") {
            gsap.to(el, {
              opacity: 0,
              y: i < stageIndex ? -20 : 20,
              scale: 0.98,
              duration: 0.6,
              ease: "power2.inOut",
              overwrite: true,
            });
          }
        });
      };

      ScrollTrigger.create({
        trigger: sectionRef.current,
        start: "top top",
        end: "bottom bottom",

        onUpdate: (self) => {
          progressRef.current = self.progress;

          // Ignore scroll-driven content changes until the drop-in
          // bounce has finished playing.
          if (!introDoneRef.current) return;

          const stageIndex = Math.min(
            STAGES.length - 1,
            Math.floor(self.progress * STAGES.length),
          );
          syncContentToStageRef.current(stageIndex);
        },
      });
    }, sectionRef);

    return () => ctx.revert();
  }, []);

  // Called once the model's entrance bounce completes. Reveals whatever
  // stage the current scroll position calls for, in case the user
  // scrolled while the model was still falling.
  const handleIntroComplete = () => {
    const stageIndex = Math.min(
      STAGES.length - 1,
      Math.floor(progressRef.current * STAGES.length),
    );
    syncContentToStageRef.current(stageIndex);
  };

  return (
    <section
      ref={sectionRef}
      className="relative h-[375vh] bg-black text-white"
    >
      {/* Sticky 3D scene */}
      <div className="sticky top-0 h-screen w-full overflow-hidden">
        <Canvas
          camera={{
            position: [0, 0, 5],
            fov: 45,
          }}
        >
          <Scene
            progressRef={progressRef}
            introDoneRef={introDoneRef}
            onIntroComplete={handleIntroComplete}
          />
        </Canvas>

        {/* CONTENT */}
        <div className="pointer-events-none absolute inset-0">
          {STAGES.map((stage, i) => (
            <div
              key={i}
              ref={(el) => {
                contentRefs.current[i] = el;
              }}
              className={`absolute max-w-md opacity-0 ${
                stage.align === "left"
                  ? "left-[8%]"
                  : stage.align === "right"
                    ? "right-[8%] text-right"
                    : "left-1/2 -translate-x-1/2 text-center"
              }`}
              style={{ top: stage.top }}
            >
              <p className="mb-3 text-sm uppercase tracking-[0.3em] text-white/50">
                {stage.eyebrow}
              </p>

              <h2 className="text-4xl font-bold leading-tight md:text-6xl">
                {stage.title[0]}
                <br />
                {stage.title[1]}
              </h2>

              {stage.body && (
                <p className="mt-6 max-w-sm text-lg text-white/60">
                  {stage.body}
                </p>
              )}

              {stage.cta && (
                <button className="pointer-events-auto mt-8 rounded-full bg-white px-8 py-4 font-semibold text-black transition hover:scale-105">
                  {stage.cta}
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

useGLTF.preload("/models/gym.glb");
