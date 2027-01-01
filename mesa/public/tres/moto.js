import { THREE } from './escena.js';

// Moto de carretera. La rueda delantera mira hacia +X.
export function moto(add) {
  const tire = '#17202c', steel = '#adbccd', blue = '#0877ee', navy = '#12346a', gold = '#ffad21';
  const oval = (color, xyz, scale, angle = 0) => add(new THREE.SphereGeometry(1, 20, 12), color, xyz, scale, [0, angle]);
  const rod = (color, a, b, r) => {
    const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b);
    const axis = end.clone().sub(start);
    const shape = new THREE.CylinderGeometry(r, r, axis.length(), 12);
    shape.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis.normalize()));
    add(shape, color, start.lerp(end, .5).toArray());
  };
  for (const x of [-.34, .34]) {
    add(new THREE.TorusGeometry(.132, .049, 12, 32), tire, [x,.181,0], [1,1,1.4]);
    add(new THREE.TorusGeometry(.09,.014,8,28), gold, [x,.181,0]);
    for (let i=0; i<6; i++) {
      const a = i*Math.PI/3;
      rod(steel,[x,.181,0],[x+.09*Math.cos(a),.181+.09*Math.sin(a),0],.011);
    }
    rod(navy,[x,.181,-.08],[x,.181,.08],.032);
    add(new THREE.TorusGeometry(.198,.016,8,24,1.95),blue,[x,.181,0],[1,1,4],[0,.68]);
  }
  for (const z of [-.077,.077]) {
    rod(steel,[-.34,.181,z],[.02,.225,z],.025);
    rod(gold,[.34,.181,z],[.19,.525,z],.018);
    rod(tire,[.20,.51,z],[.14,.58,z*2],.015);
    rod(tire,[.14,.58,z*2],[.14,.58,z*3],.021);
    rod(navy,[-.27,.39,z],[.02,.22,z],.021);
    rod(steel,[.02,.205,z],[-.34,.29,z*1.7],.031);
    rod(tire,[-.22,.26,z*1.55],[-.4,.31,z*1.75],.039);
  }
  rod(tire,[0,.29,-.11],[0,.29,.11],.108);
  rod(steel,[0,.29,-.115],[0,.29,.115],.063);
  oval(blue,[.083,.413,0],[.154,.107,.126],.18);
  oval(blue,[-.24,.402,0],[.20,.052,.10],-.18);
  oval(tire,[-.18,.433,0],[.151,.037,.105],-.13);
  oval('#ff3737',[-.423,.435,0],[.028,.023,.063]);
  oval(blue,[.26,.46,0],[.09,.095,.105]);
  oval('#fff6ce',[.334,.46,0],[.026,.065,.077]);
  oval(navy,[.24,.55,0],[.036,.088,.083],.45);
}
