//! ABI de una instancia monohilo: input_ptr, output_ptr, capacity, process, reset.
//! El host escribe hasta 4096 f32. Salida: graves, medios, agudos, centroide, pulso, nivel.
const CAPACITY: usize = 4096;
fn bounded(v: f64) -> f64 { if v.is_finite() { v.clamp(0.0, 1.0) } else { 0.0 } }
pub fn analyze(input: &[f32], rate: f64, previous: bool) -> ([f32; 6], bool) {
    if input.is_empty() || input.len() > CAPACITY || !rate.is_finite() || rate <= 0.0 { return ([0.0; 6], false); }
    let mut bands = [0.0_f64; 3];
    let (mut weight, mut weighted_hz) = (0.0, 0.0);
    for (i, &value) in input.iter().enumerate().skip(1) {
        let hz = i as f64 * rate / (2.0 * input.len() as f64);
        if hz < 20.0 { continue; }
        let a = bounded(value as f64);
        bands[if hz <= 150.0 { 0 } else if hz <= 2000.0 { 1 } else { 2 }] += a * a;
        weight += a; weighted_hz += a * hz;
    }
    let bass = bounded(bands[0].sqrt());
    let latched = if previous { bass > 0.25 } else { bass >= 0.45 };
    let rms = bounded(bands.iter().sum::<f64>().sqrt());
    ([bass as f32, bounded(bands[1].sqrt()) as f32, bounded(bands[2].sqrt()) as f32,
      if weight > 0.0 { bounded(weighted_hz / weight / (rate / 2.0)) as f32 } else { 0.0 },
      if latched && !previous { 1.0 } else { 0.0 }, bounded(1.25 * rms / (0.25 + rms)) as f32], latched)
}
static mut INPUT: [f32; CAPACITY] = [0.0; CAPACITY];
static mut OUTPUT: [f32; 6] = [0.0; 6];
static mut LATCHED: bool = false;
#[no_mangle]
pub extern "C" fn capacity() -> usize { CAPACITY }
#[no_mangle]
pub extern "C" fn input_ptr() -> *mut f32 { std::ptr::addr_of_mut!(INPUT).cast::<f32>() }
#[no_mangle]
pub extern "C" fn output_ptr() -> *const f32 { std::ptr::addr_of!(OUTPUT).cast::<f32>() }
#[no_mangle]
pub extern "C" fn reset() { unsafe { OUTPUT = [0.0; 6]; LATCHED = false; } }
#[no_mangle]
pub extern "C" fn process(len: usize, rate: f64) {
    if len > CAPACITY { reset(); return; }
    // La memoria la posee el módulo. No se aceptan punteros arbitrarios del host.
    unsafe {
        let input = std::slice::from_raw_parts(input_ptr(), len);
        let (output, latched) = analyze(input, rate, LATCHED);
        OUTPUT = output; LATCHED = latched;
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test] fn silence_invalid() {
        for input in [vec![], vec![0.0; 8], vec![f32::NAN, f32::NAN, f32::INFINITY, -1.0]] { assert_eq!(analyze(&input, 800.0, true), ([0.0; 6], false)); }
        assert_eq!(analyze(&[1.0; 8], f64::NAN, false).0, [0.0; 6]);
        assert_eq!(analyze(&vec![1.0; 4097], 48000.0, false).0, [0.0; 6]);
    }
    #[test] fn mapping_and_limits() {
        let (out, latch) = analyze(&[0.0, 0.5, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0], 800.0, false);
        assert!(latch); assert_eq!(out, [0.5, 0.0, 0.0, 0.125, 1.0, (5.0/6.0) as f32]);
        let out = analyze(&[100.0; 8], 48000.0, false).0;
        assert!(out.iter().all(|v| v.is_finite() && *v >= 0.0 && *v <= 1.0));
        assert_eq!(out[2], 1.0);
    }
    #[test] fn hysteresis() {
        let mut latch = false;
        for (amplitude, pulse, expected) in [(0.5,1.0,true),(0.3,0.0,true),(0.25,0.0,false),(0.5,1.0,true)] {
            let (out, next) = analyze(&[0.0, amplitude, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0],800.0,latch);
            assert_eq!(out[4],pulse); assert_eq!(next,expected); latch=next;
        }
    }
}
#[cfg(test)]
mod boundary_tests {
    use super::*;
    #[test] fn band_edges_and_centroid() {
        let tone = |bin: usize| { let mut v=vec![0.0;4096];v[bin]=1.0;analyze(&v,81920.0,false).0 };
        assert_eq!(tone(0)[5],0.0);assert_eq!(tone(1)[5],0.0);
        assert_eq!(tone(2)[0],1.0);assert_eq!(tone(15)[0],1.0);assert_eq!(tone(16)[1],1.0);
        assert_eq!(tone(200)[1],1.0);assert_eq!(tone(201)[2],1.0);assert_eq!(tone(201)[3],201.0/4096.0);
    }
}
