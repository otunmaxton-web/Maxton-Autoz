/**
 * Reusable shimmer skeleton primitives. All blocks share one Animated value
 * (per-instance) and use the native driver, so animations stay smooth even
 * on low-end Android.
 *
 * Public components:
 *   <SkelLine />            single shimmering bar — width % or px, optional radius.
 *   <SkelBox />             rectangular block — any width/height/radius.
 *   <SkelCircle />          circular avatar block.
 *   <SkelGroup>{...}</SkelGroup>
 *                           shares one shimmer cycle across children for
 *                           perfectly synchronised pulses.
 *
 * All blocks read their tint from the live `colors` palette in api.ts so
 * dark mode automatically picks the right surface tone.
 */
import React, { useEffect, useRef, createContext, useContext } from "react";
import { Animated, ViewStyle, StyleProp } from "react-native";
import { colors } from "@/src/api";

const ShimmerCtx = createContext<Animated.Value | null>(null);

function useShimmer(speedMs = 1100): Animated.Value {
  const shared = useContext(ShimmerCtx);
  const localRef = useRef<Animated.Value | null>(null);
  if (!localRef.current && !shared) localRef.current = new Animated.Value(0.4);
  const val = shared ?? (localRef.current as Animated.Value);
  useEffect(() => {
    // Only the OWNER (the one that created `val`) drives the loop. Children
    // sharing via context don't start their own loop.
    if (shared) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(val, { toValue: 1, duration: speedMs, useNativeDriver: true }),
        Animated.timing(val, { toValue: 0.4, duration: speedMs, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [val, speedMs, shared]);
  return val;
}

export function SkelGroup({ children, speedMs }: { children: React.ReactNode; speedMs?: number }) {
  const val = useRef(new Animated.Value(0.4)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(val, { toValue: 1, duration: speedMs ?? 1100, useNativeDriver: true }),
        Animated.timing(val, { toValue: 0.4, duration: speedMs ?? 1100, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [val, speedMs]);
  return <ShimmerCtx.Provider value={val}>{children}</ShimmerCtx.Provider>;
}

type BlockProps = {
  w?: number | string;
  h?: number;
  br?: number;
  mt?: number;
  mb?: number;
  ml?: number;
  mr?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

export function SkelBox({ w = "100%", h = 14, br = 8, mt = 0, mb = 0, ml = 0, mr = 0, style, testID }: BlockProps) {
  const opacity = useShimmer();
  return (
    <Animated.View
      testID={testID}
      style={[
        { width: w as any, height: h, borderRadius: br, marginTop: mt, marginBottom: mb, marginLeft: ml, marginRight: mr, backgroundColor: colors.surfaceAlt, opacity },
        style,
      ]}
    />
  );
}

export function SkelLine(props: BlockProps) {
  return <SkelBox {...props} />;
}

export function SkelCircle({ size = 38, mt = 0, mr = 0, ml = 0, mb = 0 }: { size?: number; mt?: number; mr?: number; ml?: number; mb?: number }) {
  return <SkelBox w={size} h={size} br={size / 2} mt={mt} mr={mr} ml={ml} mb={mb} />;
}
