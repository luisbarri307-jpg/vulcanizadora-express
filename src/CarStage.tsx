import { useEffect, useRef, useState } from "react";
import { RotateCcw, Move3D } from "lucide-react";

export default function CarStage() {
  const host = useRef<HTMLDivElement>(null);
  const reset = useRef<() => void>(() => {});
  const [status, setStatus] = useState("Cargando vehículo 3D…");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let disposed = false;
    let cleanup = () => {};
    async function init() {
      const [T, { GLTFLoader }, { OrbitControls }, { RoomEnvironment }] =
        await Promise.all([
          import("three"),
          import("three/addons/loaders/GLTFLoader.js"),
          import("three/addons/controls/OrbitControls.js"),
          import("three/addons/environments/RoomEnvironment.js"),
        ]);
      if (disposed || !host.current) return;
      const el = host.current;
      const scene = new T.Scene();
      const renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
      renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
      renderer.toneMapping = T.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.3;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = T.PCFSoftShadowMap;
      el.append(renderer.domElement);
      renderer.domElement.setAttribute(
        "aria-label",
        "Vehículo 3D ilustrativo. Arrastra para girar o usa las flechas del teclado.",
      );
      renderer.domElement.tabIndex = 0;
      const camera = new T.PerspectiveCamera(35, 1, 0.1, 100);
      camera.position.set(4.3, 2.5, 4.3);
      const controls = new OrbitControls(camera, renderer.domElement);
      controls.target.set(0, 0.7, 0);
      controls.enablePan = false;
      controls.enableZoom = false;
      controls.minPolarAngle = 0.3;
      controls.maxPolarAngle = Math.PI / 2.12;
      controls.update();
      const pmrem = new T.PMREMGenerator(renderer);
      const room = new RoomEnvironment();
      const env = pmrem.fromScene(room, 0.04);
      scene.environment = env.texture;
      room.dispose();
      pmrem.dispose();
      const light = new T.DirectionalLight(0xfff1de, 4);
      light.position.set(2, 7, 4);
      light.castShadow = true;
      light.shadow.mapSize.set(1024, 1024);
      light.shadow.camera.left = -5;
      light.shadow.camera.right = 5;
      light.shadow.camera.top = 5;
      light.shadow.camera.bottom = -5;
      light.shadow.bias = -0.001;
      scene.add(light, new T.HemisphereLight(0xffffff, 0x36363a, 2));
      const platform = new T.Mesh(
        new T.CylinderGeometry(2.7, 2.8, 0.14, 96),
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
        new T.TorusGeometry(2.72, 0.018, 8, 96),
        new T.MeshBasicMaterial({ color: 0xff6b00 }),
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = -0.07;
      scene.add(ring);
      const render = () => renderer.render(scene, camera);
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
      const resetCamera = () => {
        camera.position.set(4.3, 2.5, 4.3);
        controls.target.set(0, 0.7, 0);
        controls.update();
        render();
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
        if (e.key === "ArrowDown")
          s.phi = Math.min(Math.PI / 2.12, s.phi + 0.1);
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
        controls.dispose();
        renderer.domElement.removeEventListener("keydown", key);
        release(scene);
        env.dispose();
        renderer.dispose();
        renderer.domElement.remove();
      };
      resize();
      const gltf = await new GLTFLoader().loadAsync("/models/deportivo.glb");
      if (disposed) {
        release(gltf.scene);
        return;
      }
      const car = gltf.scene;
      const box = new T.Box3().setFromObject(car);
      const size = box.getSize(new T.Vector3());
      const scale = 4.5 / Math.max(size.x, size.z);
      car.scale.multiplyScalar(scale);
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
      setStatus("");
      render();
    }
    init().catch(() => {
      if (!disposed)
        setStatus(
          "No se pudo abrir el visor 3D. Puedes seguir usando los demás módulos.",
        );
    });
    return () => {
      disposed = true;
      cleanup();
    };
  }, [attempt]);
  return (
    <div className="car-stage">
      <div className="stage-word" aria-hidden="true">
        EXPRESS
      </div>
      <div ref={host} className="canvas-host" />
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
          <Move3D size={15} /> Arrastra para explorar · modelo ilustrativo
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
