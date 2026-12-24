//! `christopher-core` for the browser.
//!
//! The explainer page (`web/`) runs the same reference model as the rest of the project, so nothing
//! about the Enigma or the bombe is re-implemented in TypeScript. The interface is one function:
//! a JSON request goes in, a JSON response comes out ([`handle`]). [`alloc`] / [`call`] / [`release`]
//! carry the bytes across the WebAssembly boundary, so no binding generator is needed.

use std::collections::VecDeque;

use christopher_core::alphabet::{self, FULL, N};
use christopher_core::bombe::{self, BombeOptions, Position, Stop, WheelOrder};
use christopher_core::check;
use christopher_core::enigma::{Enigma, Key, Model};
use christopher_core::menu::{self, Menu};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

/// How the crib is laid against the ciphertext, and how many scramblers the menu may use.
#[derive(Deserialize)]
struct MenuSpec {
    cipher: String,
    crib: String,
    offset: usize,
    max_edges: usize,
}

#[derive(Deserialize)]
struct OrderSpec {
    reflector: String,
    /// Left, middle, right.
    rotors: [String; 3],
}

#[derive(Deserialize)]
#[serde(tag = "op", rename_all = "snake_case")]
enum Request {
    /// Encipher `text` and return the path of every letter through the machine.
    Encipher { order: OrderSpec, rings: String, positions: String, plugboard: String, text: String },
    /// Offsets at which the crib can lie.
    Offsets { cipher: String, crib: String },
    Menu { menu: MenuSpec },
    /// Final state of the 676 wires at one drum position.
    State { menu: MenuSpec, order: OrderSpec, position: [u8; 3], wire: u8, diagonal: bool },
    /// The same, wire by wire in the order the current arrives.
    Spread { menu: MenuSpec, order: OrderSpec, position: [u8; 3], wire: u8, diagonal: bool },
    /// All 17,576 positions of one wheel order.
    Run { menu: MenuSpec, order: OrderSpec, diagonal: bool },
    /// Check one stop against the whole crib.
    Check { menu: MenuSpec, order: OrderSpec, position: [u8; 3], register: u32 },
    /// Every Enigma I wheel order (60 rotor orders × 2 reflectors).
    Orders,
}

#[derive(Serialize)]
struct Lit {
    cable: u8,
    wire: u8,
    /// Number of connections between this wire and the input.
    step: u16,
    from: Option<(u8, u8)>,
    /// Menu edge that carried the current here; `None` = diagonal board (or the input itself).
    edge: Option<usize>,
}

type Res<T> = Result<T, String>;

fn text<E: std::fmt::Display>(e: E) -> String {
    e.to_string()
}

impl MenuSpec {
    fn build(&self) -> Res<Menu> {
        let cipher = alphabet::clean(&self.cipher);
        let full = Menu::from_crib(&cipher, &alphabet::clean(&self.crib), self.offset).map_err(text)?;
        Ok(full.select(self.max_edges))
    }
}

impl OrderSpec {
    fn build(&self) -> Res<WheelOrder> {
        let [l, m, r] = &self.rotors;
        WheelOrder::new(&self.reflector, None, [l, m, r]).map_err(text)
    }
}

fn position([left, middle, right]: [u8; 3]) -> Position {
    Position { greek: 0, left: left % 26, middle: middle % 26, right: right % 26 }
}

fn encipher(order: &OrderSpec, rings: &str, positions: &str, plugboard: &str, input: &str) -> Res<Value> {
    let [l, m, r] = &order.rotors;
    let key = Key::parse("enigma-i", &order.reflector, None, [l, m, r], rings, positions, plugboard).map_err(text)?;
    let mut e = Enigma::new(&key).map_err(text)?;
    let mut presses = Vec::new();
    for c in alphabet::clean(input) {
        e.step();
        // key, after plugboard, after R, M, L, reflector, L, M, R, plugboard (= lamp)
        let mut path = vec![c, e.plugboard.map(c)];
        let mut x = path[1];
        for rotor in e.rotors.iter().rev() {
            x = rotor.forward(x);
            path.push(x);
        }
        x = e.reflector.map[x as usize];
        path.push(x);
        for rotor in &e.rotors {
            x = rotor.backward(x);
            path.push(x);
        }
        path.push(e.plugboard.map(x));
        presses.push(json!({ "path": path, "window": alphabet::to_string(&e.positions()) }));
    }
    let wiring = |r: &christopher_core::enigma::Rotor| (0..N as u8).map(|c| r.forward(c)).collect::<Vec<_>>();
    Ok(json!({
        "presses": presses,
        "window": alphabet::to_string(&e.positions()),
        "wiring": {
            "plugboard": (0..N as u8).map(|c| e.plugboard.map(c)).collect::<Vec<_>>(),
            "right": wiring(&e.rotors[2]),
            "middle": wiring(&e.rotors[1]),
            "left": wiring(&e.rotors[0]),
            "reflector": e.reflector.map.to_vec(),
        },
    }))
}

/// Breadth-first version of [`bombe::Plugged::propagate`] that remembers how each wire was reached.
fn spread(menu: &Menu, order: &WheelOrder, p: Position, wire: u8, diagonal: bool) -> Vec<Lit> {
    let table = order.scramblers(p.greek, p.left, p.middle);
    let mut live = [0u32; N];
    let mut out: Vec<Lit> = Vec::new();
    let mut queue = VecDeque::new();
    live[menu.test_letter as usize] |= 1 << wire;
    out.push(Lit { cable: menu.test_letter, wire, step: 0, from: None, edge: None });
    queue.push_back(0usize);
    while let Some(i) = queue.pop_front() {
        let (a, w, step) = (out[i].cable, out[i].wire, out[i].step);
        let mut reach = |cable: u8, wire: u8, edge: Option<usize>| {
            if live[cable as usize] >> wire & 1 == 0 {
                live[cable as usize] |= 1 << wire;
                queue.push_back(out.len());
                out.push(Lit { cable, wire, step: step + 1, from: Some((a, w)), edge });
            }
        };
        for (e, edge) in menu.edges.iter().enumerate() {
            let other = match a {
                _ if a == edge.plain => edge.cipher,
                _ if a == edge.cipher => edge.plain,
                _ => continue,
            };
            let right = (p.right as usize + edge.pos as usize) % N;
            reach(other, table[right][w as usize], Some(e));
        }
        if diagonal {
            reach(w, a, None);
        }
    }
    out
}

fn answer(request: Request) -> Res<Value> {
    Ok(match request {
        Request::Encipher { order, rings, positions, plugboard, text } => {
            encipher(&order, &rings, &positions, &plugboard, &text)?
        }
        Request::Offsets { cipher, crib } => {
            json!(menu::possible_offsets(&alphabet::clean(&cipher), &alphabet::clean(&crib)))
        }
        Request::Menu { menu } => {
            let m = menu.build()?;
            json!({
                "edges": m.edges.iter().map(|e| json!({ "plain": e.plain, "cipher": e.cipher, "pos": e.pos })).collect::<Vec<_>>(),
                "test_letter": m.test_letter,
                "input_wire": m.input_wire,
                "letters": m.letters().count_ones(),
                "loops": m.loops(),
            })
        }
        Request::State { menu, order, position: p, wire, diagonal } => {
            let opts = BombeOptions { diagonal_board: diagonal, ..Default::default() };
            let plugged = bombe::Plugged::new(&menu.build()?);
            json!(plugged.trace(&order.build()?, position(p), wire % 26, &opts).to_vec())
        }
        Request::Spread { menu, order, position: p, wire, diagonal } => {
            json!(spread(&menu.build()?, &order.build()?, position(p), wire % 26, diagonal))
        }
        Request::Run { menu, order, diagonal } => {
            let opts = BombeOptions { diagonal_board: diagonal, ..Default::default() };
            let result = bombe::run(&menu.build()?, &order.build()?, &opts);
            let stops: Vec<Value> = result
                .stops
                .iter()
                .map(|s| {
                    let p = s.position;
                    json!({ "position": [p.left, p.middle, p.right], "register": s.test_register })
                })
                .collect();
            json!({ "positions": result.positions, "stops": stops })
        }
        Request::Check { menu: spec, order, position: p, register } => {
            let menu = spec.build()?;
            let stop = Stop {
                wheel_order: order.build()?,
                position: position(p),
                test_register: register & FULL,
                turnover_at: None,
            };
            let found = check::check_stop(&alphabet::clean(&spec.cipher), &menu, &stop, true);
            json!({
                "candidates": stop.stecker_candidates(),
                "hypotheses": check::stecker_hypotheses(&menu, &stop, true).len(),
                "solutions": found.iter().map(|s| json!({
                    "plaintext": s.plaintext_string(),
                    "rings": alphabet::to_string(&s.key.rings),
                    "positions": alphabet::to_string(&s.key.positions),
                    "pairs": s.key.plugboard.pairs().iter().map(|&(a, b)| alphabet::to_string(&[a, b])).collect::<Vec<_>>(),
                    "guessed": s.guessed,
                })).collect::<Vec<_>>(),
            })
        }
        Request::Orders => json!(WheelOrder::all(Model::EnigmaI)
            .iter()
            .map(|o| json!({ "reflector": o.reflector.name, "rotors": o.rotors.map(|r| r.name.clone()) }))
            .collect::<Vec<_>>()),
    })
}

/// Answer one JSON request with `{"ok": …}` or `{"error": "…"}`.
pub fn handle(request: &str) -> String {
    let result = serde_json::from_str(request).map_err(text).and_then(answer);
    match result {
        Ok(v) => json!({ "ok": v }),
        Err(e) => json!({ "error": e }),
    }
    .to_string()
}

/// Reserve `len` bytes for a request.
#[no_mangle]
pub extern "C" fn alloc(len: usize) -> *mut u8 {
    Box::into_raw(vec![0u8; len].into_boxed_slice()) as *mut u8
}

/// Free a buffer from [`alloc`] or [`call`].
///
/// # Safety
/// `ptr` and `len` must describe exactly one such buffer that has not been freed yet.
#[no_mangle]
pub unsafe extern "C" fn release(ptr: *mut u8, len: usize) {
    drop(Box::from_raw(std::ptr::slice_from_raw_parts_mut(ptr, len)));
}

/// Handle the request in `ptr[..len]` (from [`alloc`], consumed here). The response is a new buffer,
/// returned as `address << 32 | length`; the caller frees it with [`release`].
///
/// # Safety
/// `ptr` and `len` must come from [`alloc`].
#[no_mangle]
pub unsafe extern "C" fn call(ptr: *mut u8, len: usize) -> u64 {
    let request = Box::from_raw(std::ptr::slice_from_raw_parts_mut(ptr, len));
    let response = match std::str::from_utf8(&request) {
        Ok(s) => handle(s),
        Err(e) => json!({ "error": e.to_string() }).to_string(),
    };
    let bytes = response.into_bytes().into_boxed_slice();
    let n = bytes.len() as u64;
    (Box::into_raw(bytes) as *mut u8 as usize as u64) << 32 | n
}

#[cfg(test)]
mod tests {
    use super::*;

    const PLAIN: &str = "ANXOBERKOMMANDODERWEHRMACHTXWETTERVORHERSAGEFUERDIENORDSEEXHEUTEKLAR";

    fn ask(request: Value) -> Value {
        let response: Value = serde_json::from_str(&handle(&request.to_string())).unwrap();
        response.get("ok").cloned().unwrap_or_else(|| panic!("{response}"))
    }

    fn cipher() -> String {
        let r = ask(json!({ "op": "encipher", "order": order(), "rings": "GMC", "positions": "KDC",
            "plugboard": "AQ BZ CR DM EV FW GK HN IU JP", "text": PLAIN }));
        r["presses"].as_array().unwrap().iter()
            .map(|p| alphabet::to_char(p["path"][9].as_u64().unwrap() as u8)).collect()
    }

    fn order() -> Value {
        json!({ "reflector": "B", "rotors": ["III", "V", "II"] })
    }

    fn spec(crib: &str) -> Value {
        json!({ "cipher": cipher(), "crib": crib, "offset": 28, "max_edges": 14 })
    }

    #[test]
    fn path_agrees_with_core() {
        let key = Key::parse("enigma-i", "B", None, ["III", "V", "II"], "GMC", "KDC", "AQ BZ CR DM EV FW GK HN IU JP").unwrap();
        let expected = Enigma::new(&key).unwrap().process(&alphabet::clean(PLAIN));
        assert_eq!(cipher(), alphabet::to_string(&expected));
    }

    #[test]
    fn spread_reaches_the_same_wires_as_core() {
        for diagonal in [true, false] {
            for position in [[0, 0, 0], [4, 17, 9], [25, 3, 12]] {
                let req = |op: &str| json!({ "op": op, "menu": spec("WETTERVORHERSAGE"), "order": order(),
                    "position": position, "wire": 0, "diagonal": diagonal });
                let mut live = [0u32; N];
                for lit in ask(req("spread")).as_array().unwrap() {
                    live[lit["cable"].as_u64().unwrap() as usize] |= 1 << lit["wire"].as_u64().unwrap();
                }
                assert_eq!(json!(live.to_vec()), ask(req("state")));
            }
        }
    }

    #[test]
    fn run_and_check_recover_the_message() {
        let menu = spec("WETTERVORHERSAGEFUERDIE");
        let run = ask(json!({ "op": "run", "menu": menu, "order": order(), "diagonal": true }));
        assert_eq!(run["positions"], 17576);
        let read = run["stops"].as_array().unwrap().iter().any(|s| {
            let r = ask(json!({ "op": "check", "menu": menu, "order": order(),
                "position": s["position"], "register": s["register"] }));
            r["solutions"].as_array().unwrap().iter().any(|x| x["plaintext"] == PLAIN)
        });
        assert!(read);
    }

    #[test]
    fn bad_requests_are_reported() {
        assert!(handle("{}").contains("error"));
        assert!(handle(r#"{"op":"offsets"}"#).contains("error"));
    }
}
