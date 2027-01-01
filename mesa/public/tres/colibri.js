import { THREE } from './escena.js';

// El colibrí descansa sobre la punta de la cola y mira hacia +X.
export function colibri(add) {
  const oval = (color, at, scale, rz = 0, rx = 0) =>
    add(new THREE.SphereGeometry(1, 18, 12), color, at, scale, [rx, rz]);
  const jade = '#009d78', teal = '#006974', ink = '#102439';
  for (const side of [-1, 1]) {
    oval(teal, [-.237,.194,side*.045], [.050,.235,.027], -.58, -side*.20);
    oval('#2456a0', [-.264,.207,side*.068], [.034,.219,.019], -.73, -side*.28);
  }
  oval(jade, [-.061,.43,0], [.173,.291,.159], -.47);
  oval('#d6ffe2', [.033,.405,0], [.114,.195,.133], -.5);
  oval('#cf185f', [.106,.548,0], [.119,.127,.14], -.45);
  oval('#00b889', [.083,.68,0], [.18,.17,.172]);
  oval('#00cdb8', [.094,.778,0], [.137,.081,.127]);
  for (const side of [-1,1]) {
    oval('#efffec',[.158,.709,side*.143],[.057,.055,.023]);
    oval(ink,[.166,.711,side*.154],[.045,.046,.022]);
    oval('#ffffff',[.18,.73,side*.174],[.013,.013,.007]);
    for (let i=0;i<7;i++) {
      const angle=.38+i*.158, len=.328-.019*i;
      const feather=new THREE.SphereGeometry(1,16,10).scale(.055,len,.023)
        .rotateZ(angle).rotateX(side*.57);
      const at=new THREE.Vector3(0,len*.82,0).applyAxisAngle(new THREE.Vector3(0,0,1),angle)
        .applyAxisAngle(new THREE.Vector3(1,0,0),side*.57);
      add(feather,['#22408b','#185fb4','#008dba','#00adb7','#19c6aa','#00aa89',jade][i],
        [at.x-.07,at.y+.48,at.z+side*.095]);
    }
    oval(teal,[-.14,.58,side*.17],[.099,.187,.06],.78,side*.52);
  }
  add(new THREE.ConeGeometry(.032,.357,16),ink,[.416,.694,0],undefined,[0,-1.51]);
}
