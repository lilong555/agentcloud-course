import { Mesh, LIGHT, DARK, SHADOW, METAL, pose, combine, TAU } from './geometry.js';

const black=0x111923, iron=0x31425a, blue=0x537286, bronze=0xbc8356, pearl=0xd6e0d6;
const amber=0xffb120, orange=0xff5722, cyan=0x55effc, ruby=0xff1224;
const side=[-1,1];

function chassis(heavy){
  const m=new Mesh();
  const shell=heavy?0xf16527:0xd6d8cd;
  m.box(0,-.16,.04,1.06,.89,.79,black,.14);
  m.box(0,-.28,-.13,.97,.61,.64,iron,.14);
  m.box(0,-.61,0,.76,.21,.6,black,.07);
  m.box(0,-.45,-.48,.56,.16,.066,shell,.04);
  m.box(0,-.42,-.52,.35,.05,.02,orange,0,LIGHT);
  for(const s of side){
    m.box(.44*s,.22,.14,.42,.8,.65,iron,.125);
    m.box(.385*s,.06,-.35,.3,.52,.29,shell,.08);
    m.box(.4*s,.13,-.512,.24,.09,.03,orange,0,LIGHT);
    m.box(.485*s,-.25,.16,.25,.44,.75,shell,.06);
    m.tube([s*.43,.23,.29],[s*.57,.95,.31],.065,black,6);
    m.tube([s*.57,.94,.31],[s*.59,1.06,.31],.05,ruby,6,LIGHT);
    m.box(s*.74,.1,.04,.5,.53,.57,shell,.12);
    m.box(s*.75,.205,-.25,.44,.086,.045,orange);
    m.box(s*.76,-.02,-.275,.31,.096,.045,black,.024);
    m.tube([s*.75,-.08,.03],[s*.78,-.37,-.06],.166,black);
    const count=heavy?3:1;
    for(let i=0;i<count;i++){
      const a=TAU*i/count,x=s*(.76+(heavy?.13:0)*Math.cos(a)),y=-.39+(heavy?.13:0)*Math.sin(a);
      m.tube([x,y,.12],[x,y,-.65],heavy?.133:.216,iron);
      m.tube([x,y,-.65],[x,y,-.79],heavy?.12:.185,black);
      m.tube([x,y,-.79],[x,y,-.801],heavy?.07:.11,orange,8,LIGHT);
      m.tube([x,y,-.801],[x,y,-.813],heavy?.043:.064,black);
    }
    m.box(s*.76,-.35,-.12,.46,.46,.4,heavy?orange:shell,.09);
    if(heavy){
      m.box(s*.78,.49,.1,.64,.42,.6,iron,.08);
      for(let i=0;i<3;i++)m.tube([s*(.596+i*.185),.48,-.22],[s*(.596+i*.185),.48,-.26],.067,redLight,6,LIGHT);
      m.box(s*.78,.77,.15,.51,.13,.44,shell,.04);
    }
  }
  // The crimson optical slit and the exposed reactor are player weak points.
  m.box(0,.39,-.144,.66,.59,.6,black,.12);
  m.box(0,.66,-.12,.83,.23,.73,shell,.08);
  m.box(0,.47,-.49,.75,.24,.2,0x261622,.078);
  m.box(0,.49,-.602,.58,.09,.04,ruby,.02,LIGHT);
  m.box(0,.49,-.624,.22,.054,.014,0xffd0a2,.01,LIGHT);
  for(const s of side)m.box(s*.34,.315,-.369,.15,.26,.34,blue,.045);
  m.tube([0,0,-.4],[0,0,-.55],.287,black,8);
  m.tube([0,0,-.55],[0,0,-.59],.237,orange,8,LIGHT);
  m.tube([0,0,-.59],[0,0,-.61],.161,0x611829,8,DARK);
  m.tube([0,0,-.61],[0,0,-.62],.113,0xffe682,8,LIGHT);
  return m.finish();
}
const redLight=0xff4121;
function leg(){
  const m=new Mesh();
  m.tube([0,.06,0],[0,-.43,.03],.151,black);
  m.box(0,-.21,.06,.36,.36,.4,iron,.055);
  m.box(0,-.39,-.097,.36,.29,.31,pearl,.061);
  m.tube([0,-.44,0],[0,-.91,.04],.157,black);
  m.box(0,-.686,.025,.36,.38,.46,iron,.075);
  m.box(0,-.65,-.217,.24,.23,.068,orange,.032);
  m.box(0,-.95,-.11,.47,.22,.76,black,.064);
  m.box(0,-.89,-.25,.4,.162,.51,blue,.038);
  return m.finish();
}

function hornet(){
  const m=new Mesh();
  m.box(0,.07,.02,1.17,.68,.87,black,.21);
  m.box(0,.33,.08,1.13,.27,.85,pearl,.1);
  m.box(0,-.22,0,.82,.22,.64,0xdf351d,.08);
  m.tube([0,0,-.22],[0,0,-.51],.362,iron,10);
  m.tube([0,0,-.5],[0,0,-.562],.288,0xff1d1e,10,LIGHT);
  m.tube([0,0,-.562],[0,0,-.59],.192,0x6a0716,10,DARK);
  m.tube([0,0,-.59],[0,0,-.6],.132,0xffde79,10,LIGHT);
  for(const s of side){
    m.tube([.42*s,0,0],[1.02*s,.21,.02],.11,iron);
    m.part(pose(.91*s,.01,0,0,0,-.16*s),()=>{
      m.box(0,.075,0,.43,.33,.93,orange,.069);
      m.box(0,.15,-.45,.34,.1,.11,pearl,.03);
      m.tube([0,.23,.01],[0,-.22,.01],.286,black,8,METAL,.22);
      m.tube([0,-.21,.01],[0,-.32,.01],.17,0xffb943,8,LIGHT,.105);
      m.tube([0,-.31,.01],[0,-.54,.01],.09,0xff631a,8,LIGHT,.01);
      m.box(s*.17,.39,.24,.052,.51,.37,steelBlue,.025);
    });
    m.box(s*.43,-.25,-.02,.24,.25,.52,iron,.045);
    m.tube([s*.43,-.25,-.21],[s*.43,-.25,-.5],.093,black);
    m.tube([s*.43,-.25,-.5],[s*.43,-.25,-.509],.061,ruby,6,LIGHT);
  }
  return m.finish();
}
const steelBlue=0x364a5a;

function shadow(){
  const m=new Mesh();
  m.disk(0,0,0,1.05,.58,0xa8684a,12,SHADOW);
  m.disk(0,.005,0,.76,.39,0x854b42,12,SHADOW);
  return m.finish();
}
function medkit(){
  const m=new Mesh();
  m.box(0,0,0,.81,.66,.45,black,.095);
  m.box(0,.25,0,.78,.1,.475,cyan,0,LIGHT);
  for(const s of side){
    m.box(0,-.034,s*.238,.45,.11,.052,cyan,0,LIGHT);
    m.box(0,-.034,s*.238,.11,.41,.052,cyan,0,LIGHT);
    m.box(s*.424,0,0,.06,.45,.307,pearl,.027);
  }
  return m.finish();
}

function carbine(scatter){
  const m=new Mesh();
  const shell=scatter?0xef6331:0xbaceda;
  const accent=scatter?amber:cyan;
  // Arms, wrist plates, grips.
  m.tube([-.33,-.39,.17],[-.069,-.109,.67],.113,0x26374d,8,METAL,.071);
  m.tube([-.19,-.235,.458],[-.12,-.15,.59],.102,0x977665,8,METAL,.08);
  m.tube([-.167,-.19,.516],[-.139,-.165,.547],.099,iron);
  m.tube([-.141,-.163,.545],[-.13,-.15,.561],.097,accent,8,LIGHT);
  m.box(-.03,-.106,.65,.19,.125,.22,black,.041);
  for(let i=0;i<4;i++)m.box(-.09,-.058,.564+.05*i,.077,.088,.043,iron,.021);
  m.tube([.24,-.431,.026],[.04,-.145,.299],.132,0x263446,8,METAL,.085);
  m.box(.02,-.131,.26,.132,.15,.175,black,.046);
  // Upper receiver and rear stock.
  m.box(0,-.011,.34,.167,.187,.485,black,.031);
  m.box(0,-.012,.283,.175,.148,.24,iron,.028);
  m.box(0,.037,.346,.148,.126,.473,shell,.022);
  m.box(0,.081,.349,.104,.062,.4,iron,.015);
  m.box(0,-.064,.414,.178,.054,.343,0x171e2a,.015);
  m.box(0,-.142,.448,.093,.18,.124,iron,.014);
  m.box(0,-.226,.45,.108,.036,.149,black,.01);
  for(const s of side){
    m.box(s*.083,.02,.339,.019,.089,.23,black,.012);
    m.box(s*.096,.028,.345,.008,.041,.21,steelBlue);
    m.box(s*.102,.029,.354,.004,.018,.153,accent,0,LIGHT);
    m.box(s*.087,-.021,.194,.02,.069,.088,orange,.007);
    for(let i=0;i<4;i++) m.box(s*.095,-.03,.278+.05*i,.012,.014,.026,bronze);
    m.box(s*.077,.016,.522,.042,.145,.116,shell,.012);
    m.box(s*.079,.016,.503,.042,.154,.034,orange,.01);
  }
  m.box(0,.024,.109,.177,.16,.071,black,.04);
  m.box(0,.024,.069,.126,.089,.018,iron,.017);
  m.box(0,.027,.057,.09,.04,.01,accent,.008,LIGHT);
  // The two silhouettes stay distinct even seen from behind the stock.
  if(scatter){
    m.box(0,.054,.32,.23,.14,.393,shell,.028);
    m.box(0,.12,.284,.196,.04,.25,iron,.013);
    m.box(0,.142,.258,.111,.014,.111,black,.006);
    for(let j=0;j<3;j++)m.box(0,.15,.223+.031*j,.08,.005,.012,amber,0,LIGHT);
    for(const s of side){
      const x=s*.076;
      m.box(x,.138,.411,.043,.073,.052,black,.012);
      m.box(x,.161,.381,.018,.016,.009,amber,.002,LIGHT);
      m.tube([x,.023,.44],[x,.023,1.038],.078,steelBlue,10);
      for(const z of [.484,.734,.917,1.012])m.tube([x,.023,z],[x,.023,z+.046],.085,black,10);
      for(const z of [.544,.793,.977])m.tube([x,.023,z],[x,.023,z+.025],.08,amber,10,LIGHT);
      for(let j=0;j<3;j++){
        const z=.224+.057*j;
        m.tube([s*.122,.061,z],[s*.122,-.065,z],.026,0xc63826,8);
        m.tube([s*.122,.061,z],[s*.122,.085,z],.028,bronze,8);
      }
    }
    m.box(0,-.03,.637,.336,.145,.16,shell,.03);
    for(let j=0;j<4;j++)m.box(0,-.03,.581+.037*j,.35,.151,.016,black,.019);
    m.box(0,.102,.963,.025,.066,.063,black,.004);
    m.box(0,.142,.964,.021,.016,.055,amber,.004,LIGHT);
    return m.finish();
  }
  // Rail, sight frame and vented shroud.
  for(let j=0;j<12;j++)m.box(0,.119,.195+j*.031,.087,.016,.021,black,.003);
  m.box(0,.145,.35,.131,.05,.154,iron,.013);
  for(const s of side) {
    m.box(s*.056,.198,.34,.018,.108,.06,black,.005);
    m.box(s*.056,.205,.305,.011,.046,.012,accent,.004,LIGHT);
  }
  m.box(0,.254,.34,.127,.016,.061,black,.006);
  m.box(0,.169,.339,.046,.012,.081,accent,0,LIGHT);
  m.box(0,.004,.719,.139,.169,.319,iron,.024);
  m.box(0,.018,.716,.159,.129,.235,shell,.024);
  for(let j=0;j<6;j++) {
    for(const s of side)m.box(.081*s,.022,.624+.036*j,.012,.049,.02,black,.005);
    m.box(0,.098,.625+.036*j,.113,.023,.019,black,.003);
  }
  m.box(0,.111,.843,.06,.07,.041,iron,.008);
  m.box(0,.148,.843,.024,.026,.025,accent,.003,LIGHT);
  m.tube([0,.018,.799],[0,.018,.995],.054,black);
  m.tube([0,.018,.89],[0,.018,.925],.059,accent,8,LIGHT);
  m.tube([0,.018,.946],[0,.018,1.065],.067,steelBlue);
  for(let i=0;i<3;i++)m.tube([0,.018,.96+.029*i],[0,.018,.977+.029*i],.07,black);
  return m.finish();
}

export function createModels(){
  const scout=hornet(), walker=chassis(false), boss=chassis(true);
  const foot=leg(), shade=shadow(), crate=medkit(), guns=[carbine(false),carbine(true)];
  const bolt=new Mesh().tube([0,0,-.22],[0,0,.19],.098,0xff4926,6,LIGHT,.061).finish();
  return {
    unit(renderer,e,t) {
      const {x,y,z,yaw,scale,kind}=e;
      const flying=kind==='fly';
      renderer.draw(shade,pose(x-.33,.05,z-.11,yaw,0,0,scale*(flying?.71:1)));
      const base=pose(x,y,z,yaw,flying?Math.sin(t*2+z)*.09:0,flying?Math.sin(t*3+x)*.09:0,scale);
      const flash=Math.min(1,(e.flash||0)*14);
      renderer.draw(flying?scout:kind==='heavy'?boss:walker,base,flash);
      if(!flying)for(const s of side){
        const step=(e.stride||0)*s;
        const legPose=pose(s*.291,-.607+.12*Math.max(0,step),.191*step,0,.198*step,0);
        renderer.draw(foot,combine(base,legPose),flash);
      }
    },
    pickup(renderer,x,z,t) {
      renderer.draw(shade,pose(x,.05,z,0,0,0,.57));
      renderer.draw(crate,pose(x,.65+.08*Math.sin(3*t),z,t*1.6));
    },
    bullet(renderer,b) {
      renderer.draw(bolt,pose(b.x,b.y,b.z,Math.atan2(b.vx,b.vz),Math.atan2(b.vy,Math.hypot(b.vx,b.vz)),0,b.size));
    },
    gun(renderer,weapon,matrix) {renderer.draw(guns[weapon],matrix);},
  };
}
