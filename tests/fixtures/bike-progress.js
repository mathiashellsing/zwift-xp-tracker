// Synthetic wire-format messages based on protobuf/user_storage.proto.
// No real account data or credentials are used.
export const concat = (...chunks) => Uint8Array.from(chunks.flatMap(chunk => [...chunk]));

export function varint(value) {
  value = BigInt(value);
  const bytes = [];
  do {
    let byte = Number(value & 127n);
    value >>= 7n;
    if (value) byte |= 128;
    bytes.push(byte);
  } while (value);
  return Uint8Array.from(bytes);
}

export const uint = (number, value) => concat(varint(number * 8), varint(value));
export const message = (number, bytes) => concat(varint(number * 8 + 2), varint(bytes.length), bytes);
export const text = (number, value) => message(number, new TextEncoder().encode(value));
export function float(number, value) {
  const bytes = new Uint8Array(4);
  new DataView(bytes.buffer).setFloat32(0, value, true);
  return concat(varint(number * 8 + 5), bytes);
}
export const storage = (...bikes) => concat(...bikes.map(bike => message(2, message(24, bike))));

export const bikeRecord = concat(
  text(1, 'frame-test-123'), uint(2, 2),
  float(3, 12345), float(4, 200000),
  float(5, 345), float(6, 1234),
  float(7, 900), float(8, 5400),
  uint(10, 1700000000000n), uint(11, 1700000001000n), float(15, 0.5),
  message(12, concat(uint(1, 1700000000000n), uint(2, 2), uint(3, 50000))),
);
export const bikePayload = storage(bikeRecord);
