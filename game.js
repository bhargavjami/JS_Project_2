// ===== LEVEL PLAN =====
const simpleLevelPlan = `
......................
..#................#..
..#................#..
..#.........o.o....#..
..#.@......#####...#..
..#####............#..
......#++++++++++++#..
......##############..
......................`;

// ===== VECTOR =====
class Vec {
  constructor(x,y){this.x=x;this.y=y;}
  plus(o){return new Vec(this.x+o.x,this.y+o.y);}
  times(f){return new Vec(this.x*f,this.y*f);}
}

// ===== PLAYER =====
class Player{
  constructor(pos,speed){this.pos=pos;this.speed=speed;}
  get type(){return "player";}
  static create(pos){
    return new Player(pos.plus(new Vec(0,-0.5)),new Vec(0,0));
  }
}
Player.prototype.size=new Vec(0.8,1.5);

// ===== COIN =====
class Coin{
  constructor(pos){this.pos=pos;}
  get type(){return "coin";}
  static create(pos){
    return new Coin(pos.plus(new Vec(0.2,0.1)));
  }
}
Coin.prototype.size=new Vec(0.6,0.6);

// ===== LEVEL CHARS =====
const levelChars={
  ".":"empty","#":"wall","+":"lava",
  "@":Player,"o":Coin
};

// ===== LEVEL =====
class Level{
  constructor(plan){
    let rows=plan.trim().split("\n").map(l=>[...l]);
    this.height=rows.length;
    this.width=rows[0].length;
    this.startActors=[];

    this.rows=rows.map((row,y)=>{
      return row.map((ch,x)=>{
        let type=levelChars[ch];
        if(typeof type=="string") return type;
        this.startActors.push(type.create(new Vec(x,y)));
        return "empty";
      });
    });
  }

  touches(pos,size,type){
    let xStart=Math.floor(pos.x);
    let xEnd=Math.ceil(pos.x+size.x);
    let yStart=Math.floor(pos.y);
    let yEnd=Math.ceil(pos.y+size.y);

    for(let y=yStart;y<yEnd;y++){
      for(let x=xStart;x<xEnd;x++){
        let outside=x<0||x>=this.width||y<0||y>=this.height;
        let here=outside?"wall":this.rows[y][x];
        if(here==type) return true;
      }
    }
    return false;
  }
}

// ===== STATE =====
class State{
  constructor(level,actors,status){
    this.level=level;
    this.actors=actors;
    this.status=status;
  }

  static start(level){
    return new State(level,level.startActors,"playing");
  }

  get player(){
    return this.actors.find(a=>a.type=="player");
  }
}

// ===== KEY TRACKING =====
function trackKeys(keys){
  let down=Object.create(null);
  function track(e){
    if(keys.includes(e.key)){
      down[e.key]=e.type=="keydown";
      e.preventDefault();
    }
  }
  window.addEventListener("keydown",track);
  window.addEventListener("keyup",track);
  return down;
}
const arrowKeys=trackKeys(["ArrowLeft","ArrowRight","ArrowUp"]);

// ===== PLAYER PHYSICS =====
const playerSpeed=7;
const gravity=30;
const jumpSpeed=17;

Player.prototype.update=function(time,state,keys){
  let xSpeed=0;
  if(keys.ArrowLeft) xSpeed-=playerSpeed;
  if(keys.ArrowRight) xSpeed+=playerSpeed;

  let pos=this.pos;

  // horizontal
  let movedX=pos.plus(new Vec(xSpeed*time,0));
  if(!state.level.touches(movedX,this.size,"wall")){
    pos=movedX;
  }

  // vertical
  let ySpeed=this.speed.y+time*gravity;
  let movedY=pos.plus(new Vec(0,ySpeed*time));

  if(!state.level.touches(movedY,this.size,"wall")){
    pos=movedY;
  } else if(keys.ArrowUp && ySpeed>0){
    ySpeed=-jumpSpeed;
  } else{
    ySpeed=0;
  }

  return new Player(pos,new Vec(xSpeed,ySpeed));
};

// ===== COIN COLLISION =====
Coin.prototype.collide=function(state){
  let filtered=state.actors.filter(a=>a!=this);
  let status=filtered.some(a=>a.type=="coin")?"playing":"won";
  return new State(state.level,filtered,status);
};

// ===== OVERLAP =====
function overlap(a1,a2){
  return a1.pos.x+a1.size.x>a2.pos.x &&
         a1.pos.x<a2.pos.x+a2.size.x &&
         a1.pos.y+a1.size.y>a2.pos.y &&
         a1.pos.y<a2.pos.y+a2.size.y;
}

// ===== STATE UPDATE =====
State.prototype.update=function(time,keys){
  let actors=this.actors.map(a=>
    a.update ? a.update(time,this,keys):a
  );

  let newState=new State(this.level,actors,this.status);
  let player=newState.player;

  if(this.level.touches(player.pos,player.size,"lava")){
    alert("Game Over!");
    return State.start(this.level);
  }

  for(let actor of actors){
    if(actor!=player && overlap(actor,player)){
      newState=actor.collide(newState);
    }
  }

  if(newState.status=="won"){
    alert("You collected all coins!");
    return State.start(this.level);
  }

  return newState;
};

// ===== DRAWING =====
const scale=20;

function elt(name,attrs,...children){
  let dom=document.createElement(name);
  for(let a in attrs) dom.setAttribute(a,attrs[a]);
  for(let c of children) dom.appendChild(c);
  return dom;
}

function drawGrid(level){
  return elt("table",{class:"background",
    style:`width:${level.width*scale}px`},
    ...level.rows.map(row=>
      elt("tr",{style:`height:${scale}px`},
        ...row.map(type=>elt("td",{class:type}))
      )
    )
  );
}

function drawActors(actors){
  return elt("div",{},
    ...actors.map(a=>{
      let r=elt("div",{class:`actor ${a.type}`});
      r.style.width=a.size.x*scale+"px";
      r.style.height=a.size.y*scale+"px";
      r.style.left=a.pos.x*scale+"px";
      r.style.top=a.pos.y*scale+"px";
      return r;
    })
  );
}

class DOMDisplay{
  constructor(parent,level){
    this.dom=elt("div",{class:"game"},drawGrid(level));
    this.actorLayer=null;
    parent.appendChild(this.dom);
  }

  syncState(state){
    if(this.actorLayer) this.actorLayer.remove();
    this.actorLayer=drawActors(state.actors);
    this.dom.appendChild(this.actorLayer);
  }
}

// ===== ANIMATION =====
function runAnimation(frameFunc){
  let last=null;
  function frame(time){
    if(last!=null){
      let step=Math.min(time-last,100)/1000;
      if(frameFunc(step)===false) return;
    }
    last=time;
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

// ===== START GAME =====
let level=new Level(simpleLevelPlan);
let display=new DOMDisplay(document.body,level);
let state=State.start(level);

runAnimation(time=>{
  state=state.update(time,arrowKeys);
  display.syncState(state);
});
