/**
 * Creates the same Titan character mesh used in ProfileModal / Market costume viewer.
 * Used by How to Play modal so the character preview matches My Profile and Market.
 * @param {typeof import('three')} THREE
 * @returns {THREE.Group}
 */
export function createProfileStyleTitan(THREE) {
  const character = new THREE.Group();

  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x3a3a45,
    emissive: 0x101015,
    emissiveIntensity: 0.5,
    metalness: 0.7,
    roughness: 0.3,
  });

  const jointMat = new THREE.MeshStandardMaterial({
    color: 0x4a4a55,
    emissive: 0x151518,
    emissiveIntensity: 0.5,
    metalness: 0.6,
    roughness: 0.4,
  });

  const neonMat = new THREE.MeshBasicMaterial({
    color: 0x00ffcc,
    transparent: true,
    opacity: 0.9,
  });

  const visorMat = new THREE.MeshBasicMaterial({
    color: 0x00ffff,
    transparent: true,
    opacity: 0.8,
  });

  // Torso
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.0, 0.5), darkMat);
  torso.position.y = 1.5;
  character.add(torso);

  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.3, 0.15), jointMat);
  chest.position.set(0, 1.7, 0.3);
  character.add(chest);

  const core = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 16), neonMat);
  core.position.set(0, 1.5, 0.3);
  character.add(core);

  // Head
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.45, 0.4), darkMat);
  head.position.y = 2.3;
  character.add(head);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.15, 0.1), visorMat);
  visor.position.set(0, 2.35, 0.2);
  character.add(visor);

  // Arms
  const shoulderGeo = new THREE.BoxGeometry(0.35, 0.35, 0.35);
  const armGeo = new THREE.CylinderGeometry(0.12, 0.12, 0.7, 8);

  const leftShoulder = new THREE.Mesh(shoulderGeo, darkMat);
  leftShoulder.position.set(-0.6, 1.7, 0);
  character.add(leftShoulder);
  const leftArm = new THREE.Mesh(armGeo, jointMat);
  leftArm.position.set(-0.6, 1.2, 0);
  character.add(leftArm);
  const leftRing = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.03, 8, 16), neonMat);
  leftRing.rotation.x = Math.PI / 2;
  leftRing.position.set(-0.6, 1.55, 0);
  character.add(leftRing);

  const rightShoulder = new THREE.Mesh(shoulderGeo, darkMat);
  rightShoulder.position.set(0.6, 1.7, 0);
  character.add(rightShoulder);
  const rightArm = new THREE.Mesh(armGeo, jointMat);
  rightArm.position.set(0.6, 1.2, 0);
  character.add(rightArm);
  const rightRing = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.03, 8, 16), neonMat);
  rightRing.rotation.x = Math.PI / 2;
  rightRing.position.set(0.6, 1.55, 0);
  character.add(rightRing);

  // Legs
  const legGeo = new THREE.BoxGeometry(0.3, 0.8, 0.35);
  const leftLeg = new THREE.Mesh(legGeo, darkMat);
  leftLeg.position.set(-0.25, 0.4, 0);
  character.add(leftLeg);
  const leftLegStrip = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.7), neonMat);
  leftLegStrip.position.set(-0.25, 0.4, 0.18);
  character.add(leftLegStrip);
  const rightLeg = new THREE.Mesh(legGeo, darkMat);
  rightLeg.position.set(0.25, 0.4, 0);
  character.add(rightLeg);
  const rightLegStrip = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.7), neonMat);
  rightLegStrip.position.set(0.25, 0.4, 0.18);
  character.add(rightLegStrip);

  // Jetpack
  const jetpack = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.6, 0.25), jointMat);
  jetpack.position.set(0, 1.4, -0.35);
  character.add(jetpack);

  const thrusterMat = new THREE.MeshBasicMaterial({ color: 0x00ffcc });
  const thrusterGeo = new THREE.CylinderGeometry(0.08, 0.1, 0.15, 8);
  const leftThruster = new THREE.Mesh(thrusterGeo, thrusterMat);
  leftThruster.position.set(-0.15, 1.05, -0.35);
  character.add(leftThruster);
  const rightThruster = new THREE.Mesh(thrusterGeo, thrusterMat);
  rightThruster.position.set(0.15, 1.05, -0.35);
  character.add(rightThruster);

  return character;
}
