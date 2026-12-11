/*
  El frasco 3D compartido por el hero (Hero.astro) y la Sección 5 (Scene.astro), para que los dos usen el
  mismo modelo: un modelo .glb o .gltf de public/models/ si existe, o el frasco atomizador genérico (sin
  marcas, en los colores de la paleta). three se pasa como parámetro, así este módulo no lo carga por sí
  mismo: cada componente lo importa cuando lo necesita.
*/
// un modelo de public/models/ (si existe), escalado a la altura del frasco y apoyado en el piso
export async function loadModel(THREE: typeof import('three'), url?: string) {
	if (!url) return null;
	try {
		const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
		const gltf = await new GLTFLoader().loadAsync(url);
		const model = gltf.scene;
		const box = new THREE.Box3().setFromObject(model);
		const size = box.getSize(new THREE.Vector3());
		const scale = 3.1 / Math.max(size.y, 0.001);
		model.scale.setScalar(scale);
		box.setFromObject(model);
		const center = box.getCenter(new THREE.Vector3());
		model.position.set(-center.x, -box.min.y, -center.z);
		return model;
	} catch {
		return null;
	}
}

// frasco atomizador genérico, en los colores de la paleta y sin marcas
export function buildSprayer(
	THREE: typeof import('three'),
	RoundedBoxGeometry: typeof import('three/examples/jsm/geometries/RoundedBoxGeometry.js').RoundedBoxGeometry,
) {
	const group = new THREE.Group();
	const bodyMat = new THREE.MeshPhysicalMaterial({ color: 0xf2f3f0, roughness: 0.32, clearcoat: 0.7, clearcoatRoughness: 0.25 });
	const navyMat = new THREE.MeshStandardMaterial({ color: 0x16283c, roughness: 0.45, metalness: 0.05 });
	const tealMat = new THREE.MeshPhysicalMaterial({ color: 0x187890, roughness: 0.38, clearcoat: 0.4 });

	// cuerpo: un perfil girado, con base redondeada, hombros y cuello
	const profile = [
		[0, 0],
		[0.5, 0],
		[0.6, 0.06],
		[0.64, 0.2],
		[0.64, 1.45],
		[0.6, 1.66],
		[0.46, 1.86],
		[0.28, 2.0],
		[0.25, 2.12],
		[0, 2.12],
	].map(([r, y]) => new THREE.Vector2(r, y));
	const body = new THREE.Mesh(new THREE.LatheGeometry(profile, 64), bodyMat);
	group.add(body);

	// tapa roscada
	const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.3, 48), navyMat);
	collar.position.y = 2.24;
	group.add(collar);

	// cabezal
	const head = new THREE.Mesh(new RoundedBoxGeometry(0.5, 0.46, 1.05, 4, 0.14), tealMat);
	head.position.set(0, 2.6, 0.22);
	group.add(head);

	// boquilla
	const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.2, 32), navyMat);
	nozzle.rotation.x = Math.PI / 2;
	nozzle.position.set(0, 2.6, 0.84);
	group.add(nozzle);

	// gatillo: una forma curva extruida, bajo el frente del cabezal
	const shape = new THREE.Shape();
	shape.moveTo(0, 0);
	shape.quadraticCurveTo(0.16, -0.28, 0.08, -0.64);
	shape.lineTo(-0.06, -0.64);
	shape.quadraticCurveTo(0.0, -0.3, -0.14, -0.04);
	shape.closePath();
	const triggerGeo = new THREE.ExtrudeGeometry(shape, {
		depth: 0.22,
		bevelEnabled: true,
		bevelThickness: 0.03,
		bevelSize: 0.03,
		bevelSegments: 3,
		curveSegments: 16,
	});
	triggerGeo.translate(0, 0, -0.11);
	const trigger = new THREE.Mesh(triggerGeo, tealMat);
	trigger.rotation.y = -Math.PI / 2;
	trigger.position.set(0, 2.42, 0.5);
	group.add(trigger);

	group.position.y = 0;
	return group;
}
