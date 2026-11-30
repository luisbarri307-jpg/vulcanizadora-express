import type * as Three from "three";

type Specs = [number, number, number, string];

export function buildVehicle(
  T: typeof Three,
  [length, width, height, body]: Specs,
  version: number,
) {
  const group = new T.Group();
  const paint = new T.MeshStandardMaterial({
    color: new T.Color().setHSL((version * 0.618034) % 1, 0.5, 0.42),
    metalness: 0.54,
    roughness: 0.33,
  });
  const glass = new T.MeshStandardMaterial({
    color: 0x182c3c,
    metalness: 0.42,
    roughness: 0.23,
  });
  const trim = new T.MeshStandardMaterial({ color: 0x17191c, roughness: 0.77 });
  const alloy = new T.MeshStandardMaterial({
    color: 0xa1adb6,
    metalness: 0.7,
    roughness: 0.31,
  });
  const headlight = new T.MeshBasicMaterial({ color: 0xe0f6ff });
  const taillight = new T.MeshBasicMaterial({ color: 0xf83b35 });
  const truck = body === "pickup";
  const utility = body === "suv" || body === "utility";
  const wheel = height * (truck || utility ? 0.225 : 0.218);
  const belt = height * (body === "coupe" ? 0.64 : 0.66);
  const half = length / 2;

  function add(
    geometry: Three.BufferGeometry,
    material: Three.Material,
    x = 0,
    y = 0,
    z = 0,
  ) {
    const mesh = new T.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    group.add(mesh);
    return mesh;
  }
  function section(
    rows: [number, number, number, number][],
    material: Three.Material,
  ) {
    const points: number[] = [];
    const faces: number[] = [];
    for (const [z, span, low, high] of rows) {
      const w = (width * span) / 2;
      const y = high - low;
      for (const [x, h] of [
        [-0.87, 0],
        [-1, 0.24],
        [-0.98, 0.77],
        [-0.82, 1],
        [0.82, 1],
        [0.98, 0.77],
        [1, 0.24],
        [0.87, 0],
      ]) {
        points.push(w * x, low + y * h, length * z);
      }
    }
    for (let row = 0; row < rows.length - 1; row++) {
      for (let i = 0; i < 8; i++) {
        const a = row * 8 + i,
          b = row * 8 + ((i + 1) % 8);
        faces.push(a, a + 8, b, b, a + 8, b + 8);
      }
    }
    const end = (rows.length - 1) * 8;
    for (let i = 1; i < 7; i++)
      faces.push(0, i, i + 1, end, end + i + 1, end + i);
    const geometry = new T.BufferGeometry();
    geometry.setAttribute("position", new T.Float32BufferAttribute(points, 3));
    geometry.setIndex(faces);
    geometry.computeVertexNormals();
    add(geometry, material);
  }
  const bottom = wheel * 0.78;
  section(
    [
      [-0.5, 0.86, bottom * 1.14, belt * 0.9],
      [-0.45, 1, bottom, belt * 0.98],
      [-0.31, 1, bottom, belt],
      [0.27, 1, bottom, belt],
      [0.43, 0.97, bottom, belt * 0.9],
      [0.5, 0.82, bottom * 1.16, belt * 0.75],
    ],
    paint,
  );

  const back = truck ? -0.1 : utility || body === "hatch" ? -0.43 : -0.34;
  const front = truck ? 0.26 : body === "coupe" ? 0.15 : 0.23;
  const backRoof = back + (utility ? 0.045 : 0.12);
  section(
    [
      [back, 0.83, belt * 0.96, belt + 0.012],
      [backRoof, 0.73, belt * 0.98, height * 0.97],
      [front - 0.12, 0.73, belt * 0.98, height * 0.97],
      [front, 0.8, belt * 0.94, belt + 0.012],
    ],
    glass,
  );
  section(
    [
      [backRoof - 0.025, 0.63, height * 0.947, height * 0.962],
      [backRoof, 0.74, height * 0.96, height],
      [front - 0.12, 0.74, height * 0.96, height],
      [front - 0.1, 0.63, height * 0.947, height * 0.962],
    ],
    paint,
  );

  for (const side of [-1, 1]) {
    for (const axle of [-0.32, 0.31]) {
      const x = side * width * 0.45;
      const tire = add(
        new T.CylinderGeometry(wheel, wheel, width * 0.135, 22),
        trim,
        x,
        wheel,
        axle * length,
      );
      tire.rotation.z = Math.PI / 2;
      const rim = add(
        new T.CylinderGeometry(wheel * 0.66, wheel * 0.66, 0.025, 16),
        alloy,
        x + side * width * 0.073,
        wheel,
        axle * length,
      );
      rim.rotation.z = Math.PI / 2;
      const hub = add(
        new T.CylinderGeometry(wheel * 0.24, wheel * 0.24, 0.03, 12),
        trim,
        rim.position.x + side * 0.018,
        wheel,
        axle * length,
      );
      hub.rotation.z = Math.PI / 2;
    }
    add(
      new T.BoxGeometry(
        width * (0.2 + (version % 4) * 0.025),
        height * 0.036,
        0.052,
      ),
      headlight,
      side * width * 0.31,
      belt * 0.69,
      half - 0.01,
    );
    add(
      new T.BoxGeometry(
        width * (0.2 + (version % 3) * 0.025),
        height * 0.046,
        0.05,
      ),
      taillight,
      side * width * 0.31,
      belt * 0.83,
      -half + 0.012,
    );
    add(
      new T.BoxGeometry(0.13, 0.075, 0.22),
      trim,
      side * width * 0.47,
      height * 0.73,
      front * length - 0.14,
    );
  }
  add(
    new T.BoxGeometry(width * (utility ? 0.47 : 0.36), height * 0.1, 0.045),
    trim,
    0,
    belt * 0.52,
    half + 0.009,
  );
  if (truck) {
    add(
      new T.BoxGeometry(width * 0.69, 0.026, length * 0.3),
      trim,
      0,
      belt - 0.008,
      -length * 0.31,
    );
  }
  return group;
}
