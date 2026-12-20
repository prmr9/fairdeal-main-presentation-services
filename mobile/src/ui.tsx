import React from "react";
import {
  View,
  Text,
  Pressable,
  TextInput,
  StyleSheet,
  Image,
  ActivityIndicator,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import { money, type Row } from "./api";
import {
  addQuantity,
  canIncrease,
  decreaseQuantity,
  increaseQuantity,
  type QuantityLimits,
} from "./cartQuantity";
export const C = {
  blue: "#285BA4",
  green: "#32934A",
  ink: "#232730",
  muted: "#87909d",
  line: "#e9ebf0",
  bg: "#f5f6fa",
  purple: "#4b168a",
  noticeInk: "#246d42",
  errorInk: "#a93c45",
  danger: "#b43d4a",
  alert: "#bd454f",
  caution: "#ac5b20",
  white: "#ffffff",
  lavender: "#e0d4ef",
  promoYellow: "#ffd949",
  promoGold: "#ffe45d",
  offerYellow: "#ffde24",
  demoBg: "#fff0da",
  tabIdle: "#84969f",
  placeholder: "#8a8690",
  chipActiveBg: "#edf3fc",
  infoBg: "#eef4fd",
};
// C.blue and C.green can be re-themed from /config at runtime, so brand text
// colours are read at render time instead of being frozen in a StyleSheet.
export const tint = {
  blue: () => ({ color: C.blue }),
  green: () => ({ color: C.green }),
  blueBorder: () => ({ borderColor: C.blue }),
};
export function T({ children, style, bold = false, ...props }: any) {
  return (
    <Text
      {...props}
      style={[
        {
          fontFamily: bold ? "InterSemi" : "Inter",
          color: C.ink,
          fontSize: 14,
        },
        style,
      ]}
    >
      {children}
    </Text>
  );
}
export function Button({
  title,
  onPress,
  outline = false,
  disabled = false,
  style,
}: {
  title: string;
  onPress: () => void;
  outline?: boolean;
  disabled?: boolean;
  style?: ViewStyle;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      disabled={disabled}
      onPress={onPress}
      style={[
        u.button,
        outline
          ? { backgroundColor: "white", borderWidth: 1, borderColor: C.blue }
          : { backgroundColor: C.blue },
        disabled && { opacity: 0.45 },
        style,
      ]}
    >
      <T bold style={[u.buttonText, outline ? tint.blue() : u.onBrand]}>
        {title}
      </T>
    </Pressable>
  );
}
export function Input({ label, value, onChangeText, ...props }: any) {
  return (
    <View style={{ marginBottom: 16 }}>
      {label && <T style={u.inputLabel}>{label}</T>}
      <TextInput
        accessibilityLabel={label || props.placeholder}
        placeholderTextColor="#a0a6b0"
        value={value}
        onChangeText={onChangeText}
        {...props}
        style={[u.input, props.style]}
      />
    </View>
  );
}
export function Empty({ icon = "📦", title, body, action }: any) {
  return (
    <View style={{ padding: 34, alignItems: "center", gap: 14 }}>
      <T style={u.emptyIcon}>{icon}</T>
      <T bold style={u.emptyTitle}>
        {title}
      </T>
      <T style={u.emptyBody}>{body}</T>
      {action}
    </View>
  );
}
export function Art({ p, large = false }: { p: Row; large?: boolean }) {
  if (p.image)
    return (
      <Image
        source={{ uri: p.image }}
        style={{
          width: "100%",
          height: large ? 220 : 112,
          resizeMode: "contain",
        }}
      />
    );
  return (
    <View
      style={{
        height: large ? 240 : 125,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <View
        style={[
          u.pack,
          {
            backgroundColor: p.color || C.blue,
            width: large ? 145 : 79,
            height: large ? 195 : 106,
            transform: [{ rotate: "-5deg" }],
          },
        ]}
      >
        <View style={u.packTop} />
        <T
          bold
          numberOfLines={2}
          style={[u.packBrand, large && u.packBrandLarge]}
        >
          {p.brand || p.name}
        </T>
        <T style={[u.packIcon, large && u.packIconLarge]}>{p.icon || "📦"}</T>
        <T style={[u.packCaption, large && u.packCaptionLarge]}>DEMO PACK</T>
        <View style={u.packBottom} />
      </View>
    </View>
  );
}
export function Quantity({
  count,
  limits,
  onChange,
  disabled = false,
}: {
  count: number;
  limits: QuantityLimits;
  onChange: (n: number) => void;
  /** Busy: a request is in flight. */
  disabled?: boolean;
}) {
  const plusDisabled = disabled || !canIncrease(count, limits);
  return (
    <View style={u.quantity}>
      {count > 0 ? (
        <>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Decrease quantity"
            accessibilityState={{ disabled }}
            disabled={disabled}
            onPress={() => onChange(decreaseQuantity(count, limits))}
            style={[u.qtyButton, disabled && u.qtyDisabled]}
          >
            <T bold style={u.green}>
              −
            </T>
          </Pressable>
          <T bold style={u.green}>
            {count}
          </T>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Increase quantity"
            accessibilityHint={
              plusDisabled && !disabled ? "No more available" : undefined
            }
            accessibilityState={{ disabled: plusDisabled }}
            disabled={plusDisabled}
            onPress={() => onChange(increaseQuantity(count, limits))}
            style={[u.qtyButton, plusDisabled && u.qtyDisabled]}
          >
            <T bold style={u.green}>
              +
            </T>
          </Pressable>
        </>
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add to cart"
          accessibilityState={{ disabled: plusDisabled }}
          disabled={plusDisabled}
          onPress={() => onChange(addQuantity(limits))}
          style={[
            { paddingVertical: 7, width: "100%", alignItems: "center" },
            plusDisabled && u.qtyDisabled,
          ]}
        >
          <T bold style={u.green}>
            ADD
          </T>
        </Pressable>
      )}
    </View>
  );
}
export function ProductCard({
  p,
  count,
  limits,
  onChange,
  onOpen,
  disabled,
}: any) {
  return (
    <View style={u.product}>
      <Pressable onPress={onOpen} accessibilityLabel={"View " + p.name}>
        <View style={u.productImage}>
          <Art p={p} />
          <View style={u.discount}>
            <T bold style={u.discountText}>
              {Math.round((1 - p.price / p.mrp) * 100)}% OFF
            </T>
          </View>
        </View>
        <View style={u.unit}>
          <T numberOfLines={1} style={[u.unitText, tint.blue()]}>
            {p.unit}
          </T>
        </View>
        <T numberOfLines={2} style={u.productName}>
          {p.name}
        </T>
        <View style={u.priceRow}>
          <T bold style={u.price}>
            {money(p.price)}
          </T>
          <T style={u.mrp}>{money(p.mrp)}</T>
        </View>
      </Pressable>
      <Quantity
        count={count}
        limits={limits || p}
        disabled={disabled}
        onChange={onChange}
      />
    </View>
  );
}
export function Busy() {
  return <ActivityIndicator color={C.blue} style={{ margin: 30 }} />;
}
export const u = StyleSheet.create({
  buttonText: { fontSize: 14 },
  onBrand: { color: C.white },
  inputLabel: { fontSize: 12, color: C.muted, marginBottom: 8 },
  emptyIcon: { fontSize: 52 },
  emptyTitle: { fontSize: 20, textAlign: "center" },
  emptyBody: { textAlign: "center", lineHeight: 22, color: C.muted },
  packBrand: {
    color: C.white,
    fontSize: 12,
    textAlign: "center",
    paddingHorizontal: 5,
  },
  packBrandLarge: { fontSize: 20 },
  packIcon: { fontSize: 31, textAlign: "center" },
  packIconLarge: { fontSize: 57 },
  packCaption: { color: C.white, fontSize: 7, textAlign: "center" },
  packCaptionLarge: { fontSize: 11 },
  discountText: { fontSize: 9, color: C.white },
  unitText: { fontSize: 9 },
  productName: { fontSize: 12, lineHeight: 17, height: 36, marginTop: 6 },
  priceRow: {
    flexDirection: "row",
    gap: 5,
    alignItems: "center",
    marginVertical: 7,
  },
  price: { fontSize: 12 },
  mrp: { textDecorationLine: "line-through", fontSize: 9, color: C.muted },
  button: {
    minHeight: 46,
    borderRadius: 9,
    paddingHorizontal: 18,
    justifyContent: "center",
    alignItems: "center",
  },
  input: {
    borderWidth: 1,
    borderColor: "#dce0e9",
    borderRadius: 9,
    padding: 14,
    fontFamily: "Inter",
    fontSize: 14,
    color: C.ink,
    backgroundColor: "white",
  },
  pack: {
    borderRadius: 8,
    justifyContent: "space-evenly",
    shadowColor: "#000",
    shadowOpacity: 0.13,
    shadowRadius: 5,
    shadowOffset: { width: 3, height: 4 },
    elevation: 3,
    overflow: "hidden",
  },
  packTop: { height: 5, backgroundColor: "#ffffff40" },
  packBottom: { height: 5, backgroundColor: "#00000020" },
  quantity: {
    borderColor: C.green,
    borderWidth: 1,
    borderRadius: 6,
    minHeight: 32,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: "#fff",
  },
  qtyButton: { paddingVertical: 5, paddingHorizontal: 13 },
  qtyDisabled: { opacity: 0.4 },
  green: { color: C.green, fontSize: 13 },
  product: { width: 148, marginRight: 12, paddingBottom: 10 },
  productImage: {
    height: 145,
    borderWidth: 1,
    borderColor: C.line,
    borderRadius: 12,
    justifyContent: "center",
    backgroundColor: "white",
  },
  discount: {
    position: "absolute",
    top: 0,
    right: 0,
    backgroundColor: C.blue,
    padding: 5,
    borderTopRightRadius: 11,
    borderBottomLeftRadius: 7,
  },
  unit: {
    backgroundColor: "#edf3fd",
    padding: 5,
    borderRadius: 3,
    alignSelf: "flex-start",
    marginTop: 8,
  },
  card: {
    backgroundColor: "white",
    padding: 18,
    borderRadius: 14,
    marginBottom: 13,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  heading: { fontSize: 20, marginVertical: 20 },
  muted: { color: C.muted, fontSize: 12 },
  line: { height: 1, backgroundColor: C.line, marginVertical: 16 },
});
