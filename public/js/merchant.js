// 「商人」过场中的行商。帽子随头部转动，递出金币的手臂独立于身体。
import { THREE, batchRigidParts, capsuleBetween } from './three-figures.js';
import { mat } from './scene-kit.js';

export function buildMerchant() {
  const fig = new THREE.Group(), head = new THREE.Group(), arm = new THREE.Group();
  fig.add(head, arm);
  head.position.y = .625;
  arm.position.set(.156, .536, .02);
  const jade = mat('#08746d'), hem = mat('#074340'), linen = mat('#fff0c9'),
    sash = mat('#ae3928'), scarf = mat('#ffae17'), skin = mat('#df884d'),
    hair = mat('#271919'), leather = mat('#653821'), wicker = mat('#be762e', { side: 2 }),
    straw = mat('#ffcd76'), gold = mat('#ffcf41', { metal: .46, rough: .3, emissive: '#efa119' });
  const owner = new THREE.MeshStandardMaterial({ roughness: .47 });
  function add(parent, geometry, material, x = 0, y = 0, z = 0) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x,y,z);
    parent.add(mesh);
    return mesh;
  }
  function oval(parent, material, x,y,z, w,h,d) {
    const mesh = add(parent, new THREE.SphereGeometry(1, 18, 12), material, x,y,z);
    mesh.scale.set(w,h,d);
    return mesh;
  }
  function ring(parent, material, radius, width, y) {
    const mesh = add(parent, new THREE.TorusGeometry(radius, width, 6, 40), material, 0,y);
    mesh.rotation.x = Math.PI / 2;
    return mesh;
  }
  function lathe(parent, material, points) {
    add(parent, new THREE.LatheGeometry(points.map(([r,y]) => new THREE.Vector2(r,y)), 48), material);
  }
  const line = (parent, material, a, b, r) => add(parent, capsuleBetween(a,b,r), material);

  // 底座外圈显示控制商人的玩家颜色。
  lathe(fig, owner, [[0,0],[.245,0],[.276,.024],[.276,.064],[.25,.079],[0,.079]]);
  ring(fig, gold,.253,.009,.078);
  lathe(fig, jade, [[0,.19],[.193,.19],[.125,.38],[.164,.54],[.112,.609],[0,.609]]);
  ring(fig, hem,.19,.015,.2);
  oval(fig, linen,0,.478,.115,.098,.125,.049);
  for (const s of [-1,1]) {
    oval(fig,leather,s*.081,.139,.055,.071,.075,.106);
    line(fig,hem,[s*.135,.55,.067],[s*.046,.363,.139],.03);
    line(fig,straw,[s*.13,.56,.098],[s*.039,.38,.166],.007);
  }
  ring(fig,sash,.133,.03,.36);
  oval(fig,sash,.069,.348,.134,.042,.044,.03);
  line(fig,sash,[.067,.34,.145],[.13,.222,.145],.022);
  // 旅行皮囊与绑在包顶的花布卷。
  oval(fig,leather,-.152,.446,-.167,.19,.209,.132);
  for (const [i, color] of ['#b82b27','#145088','#4f813d','#703878'].entries()) {
    const x = -.394+i*.084, y = .69+.052*(i%2);
    line(fig,mat(color),[x*.62,.484,-.189],[x,y,-.207],.048);
    line(fig,straw,[x*.94,y-.046,-.204],[x*.95,y-.036,-.205],.05);
    oval(fig,leather,x,y+.042,-.207,.025,.009,.025);
  }
  line(fig,leather,[-.154,.589,.014],[-.172,.355,.114],.025);
  line(fig,jade,[-.148,.531,0],[-.227,.384,.086],.073);
  line(fig,linen,[-.226,.391,.086],[-.218,.413,.113],.058);
  line(fig,skin,[-.217,.41,.12],[-.171,.505,.162],.037);
  oval(fig,skin,-.171,.511,.16,.048,.052,.046);
  // 递币的右手，金币略朝上以适应俯视相机。
  line(arm,jade,[0,0,0],[.081,-.103,.12],.078);
  line(arm,linen,[.08,-.107,.118],[.093,-.11,.152],.073);
  line(arm,skin,[.09,-.104,.144],[.133,-.048,.245],.042);
  line(arm,leather,[.113,-.075,.192],[.125,-.06,.216],.048);
  oval(arm,skin,.14,-.042,.266,.067,.041,.065);
  const coin = new THREE.Group();
  arm.add(coin);
  coin.position.set(.142,.004,.298);
  coin.rotation.x = .85;
  add(coin,new THREE.CylinderGeometry(.066,.066,.019,32),gold);
  ring(coin,straw,.055,.006,.011);
  add(coin,new THREE.BoxGeometry(.03,.005,.03),wicker,0,.012).rotation.y = .785;
  ring(fig,scarf,.144,.046,.591).rotation.z = -.22;
  ring(fig,scarf,.127,.041,.632);
  line(fig,scarf,[.077,.597,.133],[.14,.454,.178],.036);
  line(fig,straw,[.106,.475,.204],[.155,.489,.181],.007);

  // 黑发、低马尾和笑脸。斗笠前缘上抬，俯视时露出眉眼。
  oval(head,hair,0,.158,-.022,.198,.191,.18);
  oval(head,hair,-.109,.007,-.172,.09,.122,.082).rotation.z = -.54;
  oval(head,skin,0,.145,.048,.17,.165,.153);
  for (const s of [-1,1]) {
    oval(head,skin,s*.164,.119,.04,.034,.05,.03);
    oval(head,hair,s*.16,.203,.086,.044,.103,.059).rotation.z = s*.25;
    oval(head,hair,s*.146,.137,.134,.017,.054,.018).rotation.z = -s*.3;
    oval(head,linen,s*.069,.14,.186,.04,.019,.01).rotation.z = s*.14;
    oval(head,hair,s*.068,.141,.196,.018,.021,.009);
    oval(head,linen,s*.068-.005,.148,.205,.005,.005,.003);
    oval(head,hair,s*.069,.18,.187,.046,.011,.01).rotation.z = s*.19;
  }
  oval(head,hair,-.035,.256,.149,.118,.04,.042).rotation.z = .38;
  oval(head,hair,.092,.241,.152,.074,.031,.035).rotation.z = -.58;
  oval(head,skin,0,.107,.201,.014,.017,.014);
  oval(head,hair,0,.07,.189,.049,.016,.009).rotation.z = .13;
  oval(head,linen,0,.076,.197,.041,.008,.006).rotation.z = .13;
  const hat = new THREE.Group();
  head.add(hat);
  hat.position.y = .298;
  hat.rotation.set(-.31,0,.077);
  lathe(hat,wicker,[[0,-.017],[.367,-.017],[.38,0],[.178,.11],[.058,.151],[0,.152]]);
  ring(hat,straw,.373,.012,0);
  for (let i=0; i<24; i++) {
    const a = Math.PI*i/12;
    line(hat,straw,[.17*Math.sin(a),.111,.17*Math.cos(a)],[.37*Math.sin(a),.006,.37*Math.cos(a)],.004);
  }
  ring(hat,sash,.172,.017,.115);
  ring(hat,straw,.099,.006,.14);
  for (const group of [fig,head,hat,arm,coin]) batchRigidParts(group);
  return { fig, head, arm, setOwner(color) { owner.color.set(color); } };
}
