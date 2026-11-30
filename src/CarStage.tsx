import type { vehiclePreview } from "./vehicle-preview.mjs";
import { buildVehicle } from "./build-vehicle";
import { useEffect, useRef, useState } from "react";
import "./inspection.css";
import { RotateCcw, Move3D } from "lucide-react";
import { repairZones } from "./vehicle-catalog.mjs";

type Zone = keyof typeof repairZones;
type View = "exterior" | "interior" | "inferior";
// Coordinates are fractions of the normalized vehicle bounds, with the front at +Z.
const zoneBounds: Record<
  Zone,
  [number, number, number, number, number, number]
> = {
  general: [2, 2, 2, 3, 3, 3],
  motor: [0.12, 0.25, 0.63, 0.88, 1.02, 0.94],
  frente: [-0.02, -0.02, 0.79, 1.02, 1.02, 1.02],
  trasera: [-0.02, -0.02, -0.02, 1.02, 1.02, 0.24],
  ruedas_delanteras: [-0.02, -0.02, 0.66, 1.02, 0.49, 0.9],
  ruedas_traseras: [-0.02, -0.02, 0.1, 1.02, 0.49, 0.34],
  interior: [0.16, 0.24, 0.28, 0.84, 1.02, 0.67],
  inferior: [-0.02, -0.02, -0.02, 1.02, 0.24, 1.02],
};

export default function CarStage({
  specific = false,
  preview,
  zone = "general",
}: {
  specific?: boolean;
  preview?: ReturnType<typeof vehiclePreview>;
  zone?: Zone;
}) {
  const specs = preview && "specs" in preview ? preview.specs : undefined;
  const version = preview && "version" in preview ? preview.version : 0;
  const interactive = !specific && !specs;
  const host = useRef<HTMLDivElement>(null);
  const reset = useRef<() => void>(() => {});
  const inspect = useRef<(view: "exterior" | "interior" | "inferior") => void>(
    () => {},
  );
  const doors = useRef<(open: boolean) => void>(() => {});
  const showZone = useRef<(next: Zone) => void>(() => {});
  const latestZone = useRef(zone);
  useEffect(() => {
    latestZone.current = zone;
    showZone.current(zone);
  }, [zone]);
  const [doorsOpen, setDoorsOpen] = useState(false);
  const [view, setView] = useState<"exterior" | "interior" | "inferior">(
    "exterior",
  );
  const [status, setStatus] = useState("Cargando vehículo 3D…");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let disposed = false;
    const abort = new AbortController();
    let cleanup = () => {};
    async function init() {
      const [
        T,
        loaderModule,
        { OrbitControls },
        { RoomEnvironment },
        meshoptModule,
      ] = await Promise.all([
        import("three"),
        specs ? null : import("three/addons/loaders/GLTFLoader.js"),
        import("three/addons/controls/OrbitControls.js"),
        import("three/addons/environments/RoomEnvironment.js"),
        specs ? null : import("three/addons/libs/meshopt_decoder.module.js"),
      ]);
      if (disposed || !host.current) return;
      const el = host.current;
      const scene = new T.Scene();
      const compact = matchMedia("(max-width: 700px)").matches;
      const renderer = new T.WebGLRenderer({
        antialias: !compact,
        alpha: true,
        powerPreference: "low-power",
      });
      renderer.setPixelRatio(Math.min(devicePixelRatio, compact ? 1.25 : 1.5));
      renderer.toneMapping = T.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.3;
      renderer.shadowMap.enabled = !compact;
      renderer.shadowMap.type = T.PCFSoftShadowMap;
      el.append(renderer.domElement);
      renderer.domElement.setAttribute(
        "aria-label",
        "Vehículo 3D. Arrastra para girar o usa las flechas del teclado.",
      );
      renderer.domElement.tabIndex = 0;
      const camera = new T.PerspectiveCamera(35, 1, 0.1, 100);
      camera.position.set(4.3, 2.5, 4.3);
      const controls = new OrbitControls(camera, renderer.domElement);
      controls.target.set(0, 0.7, 0);
      controls.enablePan = false;
      controls.enableZoom = true;
      controls.minDistance = 3;
      controls.maxDistance = 10;
      controls.minPolarAngle = 0.3;
      controls.maxPolarAngle = Math.PI - 0.1;
      controls.update();
      const pmrem = new T.PMREMGenerator(renderer);
      const room = new RoomEnvironment();
      const env = pmrem.fromScene(room, 0.04);
      scene.environment = env.texture;
      room.dispose();
      pmrem.dispose();
      const light = new T.DirectionalLight(0xfff1de, 4);
      light.position.set(2, 7, 4);
      light.castShadow = !compact;
      light.shadow.mapSize.set(512, 512);
      light.shadow.camera.left = -5;
      light.shadow.camera.right = 5;
      light.shadow.camera.top = 5;
      light.shadow.camera.bottom = -5;
      light.shadow.bias = -0.001;
      scene.add(light, new T.HemisphereLight(0xffffff, 0x36363a, 2));
      const platform = new T.Mesh(
        new T.CylinderGeometry(2.7, 2.8, 0.14, 48),
        new T.MeshStandardMaterial({
          color: 0x29292b,
          metalness: 0.5,
          roughness: 0.5,
        }),
      );
      platform.position.y = -0.12;
      platform.receiveShadow = true;
      scene.add(platform);
      const ring = new T.Mesh(
        new T.TorusGeometry(2.72, 0.018, 6, 48),
        new T.MeshBasicMaterial({ color: 0xff6b00 }),
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = -0.07;
      scene.add(ring);
      let frame = 0;
      let visible = true;
      const render = () => {
        if (disposed || frame || !visible || document.hidden) return;
        frame = requestAnimationFrame(() => {
          frame = 0;
          if (!disposed && visible && !document.hidden)
            renderer.render(scene, camera);
        });
      };
      const visibility = () => render();
      document.addEventListener("visibilitychange", visibility);
      const intersection = new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        if (visible) render();
      });
      intersection.observe(el);
      const contextLost = (event: Event) => {
        event.preventDefault();
        setStatus("No se pudo mantener el visor 3D. Puedes reintentarlo.");
      };
      renderer.domElement.addEventListener("webglcontextlost", contextLost);
      controls.addEventListener("change", render);
      const resize = () => {
        if (!el.clientWidth || !el.clientHeight) return;
        camera.aspect = el.clientWidth / el.clientHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(el.clientWidth, el.clientHeight);
        render();
      };
      const observer = new ResizeObserver(resize);
      observer.observe(el);
      inspect.current = (next) => {
        const inside = next === "interior",
          below = next === "inferior";
        platform.visible = !inside && !below;
        ring.visible = platform.visible;
        controls.minDistance = inside ? 0.1 : 3;
        controls.maxDistance = inside ? 1.7 : 10;
        camera.near = inside ? 0.01 : 0.1;
        camera.fov = inside ? 75 : 35;
        camera.updateProjectionMatrix();
        if (inside) {
          camera.position.set(0, 0.91, 0.28);
          controls.target.set(0, 0.72, 1.15);
        } else {
          camera.position.set(4.3, below ? -3.5 : 2.5, 4.3);
          controls.target.set(0, 0.7, 0);
        }
        controls.update();
        render();
      };
      const resetCamera = () => {
        setView("exterior");
        setDoorsOpen(false);
        doors.current(false);
        inspect.current("exterior");
      };
      reset.current = resetCamera;
      const key = (e: KeyboardEvent) => {
        if (
          !["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home"].includes(
            e.key,
          )
        )
          return;
        e.preventDefault();
        if (e.key === "Home") {
          resetCamera();
          return;
        }
        const offset = camera.position.clone().sub(controls.target);
        const s = new T.Spherical().setFromVector3(offset);
        if (e.key === "ArrowLeft") s.theta -= 0.15;
        if (e.key === "ArrowRight") s.theta += 0.15;
        if (e.key === "ArrowUp") s.phi = Math.max(0.3, s.phi - 0.1);
        if (e.key === "ArrowDown") s.phi = Math.min(Math.PI - 0.1, s.phi + 0.1);
        camera.position
          .copy(controls.target)
          .add(new T.Vector3().setFromSpherical(s));
        controls.update();
        render();
      };
      renderer.domElement.addEventListener("keydown", key);
      const release = (root: InstanceType<typeof T.Object3D>) =>
        root.traverse((o) => {
          if (o instanceof T.Mesh) {
            o.geometry.dispose();
            const materials = Array.isArray(o.material)
              ? o.material
              : [o.material];
            materials.forEach((m) => {
              Object.values(m).forEach((v) => {
                if (v instanceof T.Texture) v.dispose();
              });
              m.dispose();
            });
          }
        });
      cleanup = () => {
        observer.disconnect();
        intersection.disconnect();
        cancelAnimationFrame(frame);
        document.removeEventListener("visibilitychange", visibility);
        renderer.domElement.removeEventListener(
          "webglcontextlost",
          contextLost,
        );
        controls.dispose();
        renderer.domElement.removeEventListener("keydown", key);
        release(scene);
        env.dispose();
        renderer.dispose();
        renderer.domElement.remove();
      };
      resize();
      let car;
      if (specs) {
        car = buildVehicle(T, specs, version);
      } else {
        if (!loaderModule || !meshoptModule)
          throw new Error("Cargador de modelos no disponible");
        const loader = new loaderModule.GLTFLoader().setMeshoptDecoder(
          meshoptModule.MeshoptDecoder,
        );
        const asset = specific
          ? "challenger-optimized.glb"
          : "deportivo-interactivo.glb";
        const response = await fetch("/models/" + asset, {
          signal: abort.signal,
        });
        if (!response.ok) throw new Error("Modelo no disponible");
        const buffer = await response.arrayBuffer();
        if (disposed) return;
        setStatus("Preparando el vehículo…");
        car = (await loader.parseAsync(buffer, "/models/")).scene;
      }
      if (disposed) {
        release(car);
        return;
      }
      const box = new T.Box3().setFromObject(car);
      const size = box.getSize(new T.Vector3());
      const scale = 4.5 / Math.max(size.x, size.z);
      car.scale.multiplyScalar(scale);
      car.updateMatrixWorld(true);
      box.setFromObject(car);
      const center = box.getCenter(new T.Vector3());
      car.position.x -= center.x;
      car.position.z -= center.z;
      car.position.y -= box.min.y;
      car.traverse((o) => {
        if (o instanceof T.Mesh) {
          o.castShadow = true;
          o.receiveShadow = true;
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of mats) {
            if (
              m instanceof T.MeshPhysicalMaterial &&
              m.name.startsWith("Paint 1")
            ) {
              m.color.set("#515158");
              m.roughness = 0.27;
              m.metalness = 0.85;
              m.clearcoat = 1;
            }
            if (
              m instanceof T.MeshPhysicalMaterial &&
              m.name.startsWith("Paint 2")
            ) {
              m.color.set("#ef650c");
              m.roughness = 0.3;
            }
          }
        }
      });
      scene.add(car);
      const left = car.getObjectByName("BodyDoorLColor1");
      const right = car.getObjectByName("BodyDoorRColor1");
      if (!specific && left && right) {
        const leftClosed = left.quaternion.clone();
        const rightClosed = right.quaternion.clone();
        doors.current = (open) => {
          left.quaternion.copy(leftClosed);
          right.quaternion.copy(rightClosed);
          if (open) {
            left.rotateZ(-1.05);
            right.rotateZ(1.05);
          }
          render();
        };
      }
      const cabinLight = new T.PointLight(0xffeedc, 1.5, 3);
      cabinLight.position.set(0, 0.95, 0);
      scene.add(cabinLight);
      scene.add(new T.HemisphereLight(0xffffff, 0xb6b9cd, 1.4));
      car.updateMatrixWorld(true);
      box.setFromObject(car);
      const extent = box.getSize(new T.Vector3());
      const zoneMin = { value: new T.Vector3() };
      const zoneMax = { value: new T.Vector3() };
      const wheelZone = { value: 0 };
      const highlight = { value: new T.Color("#13e8ff") };
      const carMin = { value: box.min.clone() };
      const carExtent = { value: extent };
      const patched = new Set<InstanceType<typeof T.Material>>();

      // Tint the existing surface so the zone follows the model and stays depth-tested.
      car.traverse((object) => {
        if (!(object instanceof T.Mesh)) return;
        const materials: InstanceType<typeof T.Material>[] = Array.isArray(
          object.material,
        )
          ? object.material
          : [object.material];
        for (const material of materials) {
          if (patched.has(material)) continue;
          patched.add(material);
          material.onBeforeCompile = (shader) => {
            Object.assign(shader.uniforms, {
              zoneMin,
              zoneMax,
              wheelZone,
              highlight,
              carMin,
              carExtent,
            });
            shader.vertexShader = shader.vertexShader
              .replace(
                "#include <common>",
                "#include <common>\nvarying vec3 surfacePosition;",
              )
              .replace(
                "#include <project_vertex>",
                "#include <project_vertex>\nsurfacePosition = (modelMatrix * vec4(transformed, 1.0)).xyz;",
              );
            shader.fragmentShader = shader.fragmentShader
              .replace(
                "#include <common>",
                `#include <common>
              varying vec3 surfacePosition;
              uniform vec3 zoneMin, zoneMax, highlight, carMin, carExtent;
              uniform float wheelZone;`,
              )
              .replace(
                "#include <opaque_fragment>",
                `vec3 p = (surfacePosition - carMin) / carExtent;
              vec3 margin = min(p - zoneMin, zoneMax - p);
              float edge = min(min(margin.x, margin.y), margin.z);
              float mask = smoothstep(0.0, 0.012, edge);
              if (wheelZone > 0.5) mask *= smoothstep(0.19, 0.27, abs(p.x - 0.5));
              outgoingLight = mix(outgoingLight, highlight * (0.85 + 0.18 * min(length(outgoingLight), 2.0)), mask * 0.92);
              #include <opaque_fragment>`,
              );
          };
          material.customProgramCacheKey = () => "taller-zone-v1";
        }
      });
      showZone.current = (next) => {
        const [x, y, z, maxX, maxY, maxZ] = zoneBounds[next];
        zoneMin.value.set(x, y, z);
        zoneMax.value.set(maxX, maxY, maxZ);
        wheelZone.value =
          next === "ruedas_delanteras" || next === "ruedas_traseras" ? 1 : 0;
        const nextView: View =
          next === "inferior"
            ? "inferior"
            : next === "interior" && interactive
              ? "interior"
              : "exterior";
        setView(nextView);
        inspect.current(nextView);
        if (next === "trasera" || next === "ruedas_traseras") {
          camera.position.z *= -1;
          controls.update();
        }
        render();
      };
      showZone.current(latestZone.current);
      setStatus("");
      render();
    }
    init().catch(() => {
      cleanup();
      if (!disposed)
        setStatus(
          "No se pudo abrir el visor 3D. Puedes seguir usando los demás módulos.",
        );
    });
    return () => {
      disposed = true;
      abort.abort();
      cleanup();
      showZone.current = () => {};
    };
  }, [attempt, specific, specs, version, interactive]);
  return (
    <div className="car-stage">
      <div className="stage-word" aria-hidden="true">
        EXPRESS
      </div>
      <div ref={host} className="canvas-host" />
      <div
        className="inspection-toolbar"
        role="group"
        aria-label="Vistas del vehículo"
      >
        {(["exterior", "interior", "inferior"] as const)
          .filter((next) => interactive || next !== "interior")
          .map((next) => (
            <button
              key={next}
              type="button"
              disabled={!!status}
              aria-pressed={view === next}
              onClick={() => {
                setView(next);
                inspect.current(next);
              }}
            >
              {next === "exterior"
                ? "Exterior"
                : next === "interior"
                  ? "Interior"
                  : "Parte inferior"}
            </button>
          ))}
        {interactive && (
          <button
            type="button"
            disabled={!!status}
            aria-pressed={doorsOpen}
            onClick={() => {
              setDoorsOpen(!doorsOpen);
              doors.current(!doorsOpen);
            }}
          >
            {doorsOpen ? "Cerrar puertas" : "Abrir puertas"}
          </button>
        )}
      </div>
      {status && (
        <div className="viewer-status" role="status">
          {status}
          {status.startsWith("No") && (
            <button
              onClick={() => {
                setStatus("Cargando vehículo 3D…");
                setAttempt((x) => x + 1);
              }}
            >
              Reintentar
            </button>
          )}
        </div>
      )}
      <div className="stage-controls">
        <span>
          <Move3D size={15} /> Arrastra para girar · pellizca para acercar
        </span>
        <button
          aria-label="Restablecer vista del vehículo"
          title="Restablecer vista"
          onClick={() => reset.current()}
        >
          <RotateCcw size={16} />
        </button>
      </div>
    </div>
  );
}
