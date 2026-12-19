import React, { useEffect, useRef, useState } from "react";
import {
  View,
  ScrollView,
  Pressable,
  TextInput,
  StyleSheet,
  Platform,
  BackHandler,
  RefreshControl,
  KeyboardAvoidingView,
  Linking,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { useFonts } from "expo-font";
import {
  api,
  productionBuild,
  placeOrder,
  pendingCheckout,
  recoverOrder,
  restore,
  setSession,
  logout,
  configureEndpoint,
  connection,
  money,
  title,
  type Row,
} from "./src/api";
import {
  T,
  Button,
  Input,
  Empty,
  Busy,
  Art,
  ProductCard,
  Quantity,
  C,
  u,
} from "./src/ui";
import {
  Addresses,
  Orders,
  OrderDetail,
  Wallet,
  Support,
  EditProfile,
  RequestProduct,
  ContentPage,
  Verification,
  Referrals,
  Notifications,
  confirmAction,
} from "./src/screens";
import { cartLineMessage, type QuantityLimits } from "./src/cartQuantity";
import { InviteLogin, ChangeCustomerPassword } from "./src/InviteLogin";
import { SupabaseAuth, SupabaseChangePassword } from "./src/SupabaseAuth";
import { accessToken, handleAuthDeepLink, initSupabase } from "./src/supabase";
type Route = { screen: string; params?: any };
export default function App() {
  return (
    <SafeAreaProvider>
      <Main />
    </SafeAreaProvider>
  );
}
function Main() {
  const [fonts] = useFonts({
      Inter: require("./assets/fonts/Inter-Regular.ttf"),
      InterSemi: require("./assets/fonts/Inter-SemiBold.ttf"),
    }),
    [ready, setReady] = useState(false),
    [signed, setSigned] = useState(false),
    [route, setRoute] = useState<Route>({ screen: "home" }),
    [history, setHistory] = useState<Route[]>([]),
    [home, setHome] = useState<any>(null),
    [config, setConfig] = useState<any>({ companyName: "Kirana Quick" }),
    [user, setUser] = useState<any>(null),
    [cart, setCart] = useState<any>({ items: [], total: 0 }),
    [addresses, setAddresses] = useState<Row[]>([]),
    [wallet, setWallet] = useState(0),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false),
    [phone, setPhone] = useState(""),
    [hasPendingOrder, setHasPendingOrder] = useState(false),
    [demoCode, setDemoCode] = useState(""),
    [challenge, setChallenge] = useState(""),
    [code, setCode] = useState(""),
    [server, setServer] = useState(false),
    [serverUrl, setServerUrl] = useState(connection()),
    [products, setProducts] = useState<Row[] | null>(null),
    [search, setSearch] = useState(""),
    [sort, setSort] = useState("popular"),
    [product, setProduct] = useState<Row | null>(null),
    [coupon, setCoupon] = useState(""),
    [coupons, setCoupons] = useState<Row[]>([]),
    [selectedAddress, setSelectedAddress] = useState(""),
    [payment, setPayment] = useState("cod"),
    [recovery, setRecovery] = useState(false);
  const scroll = useRef<ScrollView>(null);
  const { screen, params } = route;
  const notify = (s: string) => {
    setNotice(s);
    setTimeout(() => setNotice(""), 5000);
  };
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  async function refresh() {
    const [h, c, me, ca, a, w] = await Promise.all([
      api("/home"),
      api("/config"),
      api("/me"),
      api("/cart"),
      api("/addresses"),
      api("/wallet"),
    ]);
    setHome(h);
    C.blue = c.primaryColor || C.blue;
    C.green = c.accentColor || C.green;
    setConfig(c);
    setUser(me);
    setHasPendingOrder(!!(await pendingCheckout(me.id)));
    setCart(ca);
    setAddresses(a);
    setWallet(w.balance);
    setSelectedAddress((prev) =>
      a.some((x: Row) => x.id === prev)
        ? prev
        : a.find((x: Row) => x.primary)?.id || a[0]?.id || "",
    );
  }
  useEffect(() => {
    void (async () => {
      try {
        let has = await restore();
        setServerUrl(connection());
        const cfg = await api("/config");
        setConfig(cfg);
        if (cfg.authMode === "supabase" && cfg.auth) {
          // Supabase Auth: the session lives in the Supabase client.
          const sb = initSupabase(cfg.auth);
          sb.auth.onAuthStateChange((event) => {
            if (event === "PASSWORD_RECOVERY") setRecovery(true);
            if (event === "SIGNED_OUT") setSigned(false);
          });
          if (Platform.OS !== "web") {
            const onUrl = async (url: string | null) => {
              if (!url) return;
              try {
                const result = await handleAuthDeepLink(url);
                if (result === "recovery") setRecovery(true);
                if (result === "signed-in") {
                  await refresh();
                  setSigned(true);
                }
              } catch (e) {
                setError((e as Error).message);
              }
            };
            Linking.addEventListener("url", ({ url }) => void onUrl(url));
            await onUrl(await Linking.getInitialURL());
          }
          has = !!(await accessToken());
        }
        if (has) {
          await refresh();
          setSigned(true);
        }
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setReady(true);
      }
    })();
  }, []);
  function go(next: string, nextParams?: any) {
    setHistory((h) => [...h, route]);
    setRoute({ screen: next, params: nextParams });
    setError("");
    scroll.current?.scrollTo({ y: 0, animated: false });
  }
  function back() {
    if (server) {
      setServer(false);
      return;
    }
    if (history.length) {
      setRoute(history.at(-1)!);
      setHistory((h) => h.slice(0, -1));
    } else setRoute({ screen: "home" });
    setError("");
  }
  useEffect(() => {
    if (Platform.OS === "web") return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (screen !== "home" || server) {
        back();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [screen, history, server]);
  useEffect(() => {
    if (!signed) return;
    if (screen === "products" || screen === "wishlist") {
      setProducts(null);
      void run(async () =>
        setProducts(
          screen === "wishlist"
            ? await api("/wishlist")
            : (
                await api(
                  "/products?" +
                    new URLSearchParams({
                      q: search,
                      sort,
                      ...(params?.category
                        ? { category: params.category }
                        : {}),
                    }).toString(),
                )
              ).items,
        ),
      );
    }
    if (screen === "product") {
      setProduct(null);
      void run(async () => setProduct(await api("/products/" + params.id)));
    }
    if (screen === "cart")
      void run(async () => {
        setCart(await api("/cart"));
        setCoupon("");
        setCoupons(await api("/coupons"));
        if (params?.addressId) setSelectedAddress(params.addressId);
      });
  }, [screen, params?.id, params?.category, sort, signed]);
  async function quantity(p: Row, n: number) {
    await run(async () => {
      const q = await api("/cart/items", "PUT", {
        productId: p.id,
        quantity: n,
      });
      setCart(q);
      setCoupon("");
      if (n === 0) notify(`${p.name} removed from your cart`);
    });
  }
  const count = (id: string) =>
    cart.items.find((p: Row) => p.id === id)?.quantity || 0;
  // Cart lines carry fresher stock and limits than catalog rows.
  const limitsOf = (r: Row): QuantityLimits => ({
    stock: r.stock,
    minQty: r.minQty,
    maxQty: r.maxQty,
    active: r.active,
  });
  const limitsFor = (p: Row): QuantityLimits =>
    limitsOf(cart.items.find((c: Row) => c.id === p.id) || p);
  const card = (p: Row) => (
    <ProductCard
      key={p.id}
      p={p}
      count={count(p.id)}
      limits={limitsFor(p)}
      disabled={busy}
      onChange={(n: number) => void quantity(p, n)}
      onOpen={() => go("product", { id: p.id })}
    />
  );
  const props = { go, notify, run, busy, refresh, params };
  const activeAddress =
    addresses.find((a) => a.id === selectedAddress) ||
    addresses.find((a) => a.primary) ||
    addresses[0];
  const serviceable =
    activeAddress &&
    config.serviceablePincodes?.includes(activeAddress.pincode);
  const doSearch = () => {
    setSort("popular");
    if (screen === "products")
      void run(async () =>
        setProducts(
          (await api("/products?q=" + encodeURIComponent(search))).items,
        ),
      );
    else go("products");
  };
  if (!ready || !fonts)
    return (
      <SafeAreaView style={{ flex: 1, justifyContent: "center" }}>
        <Busy />
      </SafeAreaView>
    );
  const connectionPanel = (
    <View style={{ padding: 24 }}>
      <T bold style={u.heading}>
        Connect to your server
      </T>
      <T style={{ lineHeight: 23, marginBottom: 20, color: C.muted }}>
        Start the API on your computer, then enter its address below. With ADB
        reverse enabled, use http://127.0.0.1:4100.
      </T>
      <Input
        label="API server address"
        aria-label="API server address"
        value={serverUrl}
        onChangeText={setServerUrl}
        autoCapitalize="none"
        autoCorrect={false}
      />
      <Button
        title="Save and connect"
        disabled={busy}
        onPress={() =>
          void run(async () => {
            await configureEndpoint(serverUrl);
            await api("/config");
            if (signed) await refresh();
            setServer(false);
            notify("Connected to your server");
          })
        }
      />
      <Button
        title="Back"
        outline
        style={{ marginTop: 12 }}
        onPress={() => setServer(false)}
      />
    </View>
  );
  return (
    <SafeAreaView style={s.safe} edges={["top", "bottom"]}>
      <StatusBar style="dark" />
      <KeyboardAvoidingView
        style={s.frame}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        {notice ? (
          <View style={s.notice}>
            <T style={{ color: "#246d42", fontSize: 12 }}>{notice}</T>
          </View>
        ) : null}
        {error ? (
          <Pressable style={s.error} onPress={() => setError("")}>
            <T style={{ color: "#a93c45", fontSize: 12, lineHeight: 18 }}>
              {error} ×
            </T>
          </Pressable>
        ) : null}
        {signed && config.demoMode && (
          <View style={{ padding: 8, backgroundColor: "#fff0da" }}>
            <T style={{ textAlign: "center", fontSize: 12 }}>
              Demo testing only · Use fictional details · No real fulfilment
            </T>
          </View>
        )}
        {signed && hasPendingOrder && (
          <View style={{ padding: 12 }}>
            <T>
              Your last order needs confirmation. Check it before placing
              another order.
            </T>
            <Button
              title="Check pending order"
              disabled={busy}
              onPress={() =>
                void run(async () => {
                  try {
                    const order = await recoverOrder(user.id);
                    await refresh();
                    go("order", { id: order.id });
                  } finally {
                    setHasPendingOrder(!!(await pendingCheckout(user.id)));
                  }
                })
              }
            />
          </View>
        )}
        {server ? (
          connectionPanel
        ) : !signed || recovery ? (
          <ScrollView contentContainerStyle={s.login}>
            <View style={s.loginArt}>
              <View style={s.logo}>
                <T bold style={{ color: C.blue, fontSize: 35 }}>
                  K
                  <T bold style={{ color: C.green, fontSize: 35 }}>
                    Q
                  </T>
                </T>
              </View>
              <T bold style={{ fontSize: 23, marginTop: 15, color: C.blue }}>
                Kirana Quick
              </T>
              <View style={s.loginPacks}>
                {[
                  {
                    id: "a",
                    brand: "ESSENTIALS",
                    icon: "🌾",
                    color: "#e4ae35",
                  },
                  { id: "b", brand: "SNACKS", icon: "🍿", color: "#d34f46" },
                  { id: "c", brand: "HOME CARE", icon: "🧴", color: "#407aaf" },
                ].map((p) => (
                  <View key={p.id} style={{ width: 90 }}>
                    <Art p={p} />
                  </View>
                ))}
              </View>
            </View>
            <View style={{ padding: 25 }}>
              <T bold style={{ fontSize: 30, lineHeight: 39 }}>
                Supplies for Your Shop
              </T>
              <T bold style={{ fontSize: 30, color: C.blue, lineHeight: 39 }}>
                Wholesale Platform
              </T>
              <T style={{ fontSize: 19, marginTop: 22, marginBottom: 20 }}>
                {recovery
                  ? "Set a new password"
                  : challenge
                    ? "Verify your mobile number"
                    : "Log in or Sign up"}
              </T>
              {config.authMode === "supabase" ? (
                <SupabaseAuth
                  key={recovery ? "reset" : "login"}
                  initialMode={recovery ? "reset" : "login"}
                  onSignedIn={async () => {
                    await refresh();
                    setSigned(true);
                  }}
                  onPasswordReset={() =>
                    void run(async () => {
                      setRecovery(false);
                      await refresh();
                      setSigned(true);
                      notify("Your password has been changed.");
                    })
                  }
                />
              ) : config.authMode === "invite-password" ? (
                <InviteLogin
                  onSession={async (token) => {
                    await setSession(token);
                    await refresh();
                    setSigned(true);
                  }}
                />
              ) : challenge ? (
                <>
                  <T style={[u.muted, { marginBottom: 18 }]}>
                    Enter the code for +91 {phone}
                  </T>
                  <Input
                    label="6-digit code"
                    aria-label="6-digit code"
                    placeholder="6-digit code"
                    value={code}
                    onChangeText={setCode}
                    maxLength={6}
                    keyboardType="number-pad"
                  />
                  {demoCode && (
                    <View style={s.demo}>
                      <T style={{ fontSize: 12, color: C.blue }}>
                        Local demo code: {demoCode} · No SMS is sent
                      </T>
                    </View>
                  )}
                  <Button
                    title="Verify and continue"
                    disabled={busy || code.length !== 6}
                    onPress={() =>
                      void run(async () => {
                        const auth = await api("/auth/verify-otp", "POST", {
                          challengeId: challenge,
                          code,
                        });
                        await setSession(auth.token);
                        await refresh();
                        setSigned(true);
                        setChallenge("");
                      })
                    }
                  />
                  <Pressable
                    onPress={() => {
                      setChallenge("");
                      setCode("");
                    }}
                    style={{ padding: 15, alignItems: "center" }}
                  >
                    <T style={{ color: C.blue, fontSize: 12 }}>
                      Change number / request new code
                    </T>
                  </Pressable>
                </>
              ) : (
                <>
                  <Input
                    label="Mobile number"
                    aria-label="Mobile number"
                    placeholder="Enter Mobile Number"
                    value={phone}
                    onChangeText={setPhone}
                    maxLength={10}
                    keyboardType="phone-pad"
                  />
                  <Button
                    title="Continue"
                    disabled={busy || phone.length !== 10}
                    onPress={() =>
                      void run(async () => {
                        const r = await api("/auth/request-otp", "POST", {
                          phone,
                        });
                        setChallenge(r.challengeId);
                        setDemoCode(r.demoCode ?? "");
                      })
                    }
                  />
                  <T
                    style={{
                      color: C.muted,
                      fontSize: 11,
                      textAlign: "center",
                      marginTop: 16,
                      lineHeight: 18,
                    }}
                  >
                    {config.demoMode
                      ? "Demo login available for testing."
                      : "We will send a verification code to your mobile number."}
                  </T>
                </>
              )}
              {!productionBuild && (
                <Pressable
                  onPress={() => setServer(true)}
                  style={{ padding: 20, alignItems: "center" }}
                >
                  <T style={{ color: C.blue, fontSize: 12 }}>
                    Server connection settings
                  </T>
                </Pressable>
              )}
            </View>
          </ScrollView>
        ) : (
          <>
            {screen !== "home" && (
              <View style={s.topbar}>
                <Pressable
                  accessibilityLabel="Back"
                  onPress={back}
                  style={{ padding: 8 }}
                >
                  <T style={{ fontSize: 27 }}>‹</T>
                </Pressable>
                <T bold style={{ fontSize: 19, flex: 1 }}>
                  {(
                    {
                      products: params?.name || "Products",
                      product: "Product details",
                      cart: "My cart",
                      categories: "Categories",
                      profile: "Profile",
                      orders: params?.reorder ? "Reorder" : "Your orders",
                      order: "Order details",
                      addresses: "Saved addresses",
                      wallet: "Kirana Quick Wallet",
                      support: "Chat and support",
                      "edit-profile": "Your profile",
                      "customer-password": "Change password",
                      request: "Request a product",
                      page: "Information",
                      wishlist: "Saved products",
                    } as any
                  )[screen] || title(screen)}
                </T>
                <Pressable
                  accessibilityLabel="Open cart"
                  onPress={() => go("cart")}
                >
                  <T style={{ fontSize: 19 }}>
                    🛒
                    <T style={{ color: C.blue, fontSize: 11 }}>
                      {cart.items.length || ""}
                    </T>
                  </T>
                </Pressable>
              </View>
            )}
            <ScrollView
              ref={scroll}
              style={{ flex: 1 }}
              contentContainerStyle={{ paddingBottom: 28 }}
              keyboardShouldPersistTaps="handled"
              refreshControl={
                <RefreshControl
                  refreshing={busy}
                  onRefresh={() => void run(refresh)}
                  tintColor={C.blue}
                />
              }
            >
              {screen === "home" && (
                <>
                  <View
                    style={[
                      s.homeHeader,
                      { backgroundColor: home?.banners[0]?.color || C.purple },
                    ]}
                  >
                    <Pressable onPress={() => go("addresses")}>
                      <View style={u.row}>
                        <View style={{ flex: 1 }}>
                          <T bold style={{ color: "white", fontSize: 17 }}>
                            {activeAddress
                              ? serviceable
                                ? "Delivery within 24 hours"
                                : "Unserviceable area"
                              : "Choose delivery address"}{" "}
                            ▾
                          </T>
                          <T
                            numberOfLines={1}
                            style={{
                              fontSize: 11,
                              color: "#e0d4ef",
                              marginTop: 5,
                            }}
                          >
                            {activeAddress
                              ? activeAddress.line1 + ", " + activeAddress.city
                              : "Add your shop address to get started"}
                          </T>
                        </View>
                        <View style={s.round}>
                          <T bold style={{ fontSize: 11, color: C.blue }}>
                            COD
                          </T>
                        </View>
                        <Pressable
                          accessibilityLabel="Open profile"
                          onPress={() => go("profile")}
                          style={s.round}
                        >
                          <T style={{ fontSize: 18 }}>♙</T>
                        </Pressable>
                      </View>
                    </Pressable>
                    <View style={s.search}>
                      <T style={{ fontSize: 22 }}>⌕</T>
                      <TextInput
                        accessibilityLabel="Search products"
                        placeholder={'Search for "Sting"'}
                        placeholderTextColor="#8a8690"
                        style={s.searchInput}
                        value={search}
                        onChangeText={setSearch}
                        onSubmitEditing={doSearch}
                        returnKeyType="search"
                      />
                      <Pressable accessibilityLabel="Search" onPress={doSearch}>
                        <T style={{ color: C.blue, fontSize: 12 }}>Search</T>
                      </Pressable>
                    </View>
                    <Pressable
                      onPress={() =>
                        go("products", {
                          category: home?.banners[0]?.categoryId || "snacks",
                          name: "Snack Bazaar",
                        })
                      }
                      style={s.banner}
                    >
                      <View>
                        <T
                          bold
                          style={{
                            fontSize: 33,
                            color: "#ffd949",
                            lineHeight: 38,
                          }}
                        >
                          {home?.banners[0]?.title || "Snack Bazaar"}
                        </T>
                        <T
                          bold
                          style={{ fontSize: 17, color: "white", marginTop: 9 }}
                        >
                          {home?.banners[0]?.subtitle || "UP TO 20% OFF"}
                        </T>
                        <View style={s.shopNow}>
                          <T bold style={{ fontSize: 10, color: "#ffe45d" }}>
                            {home?.banners[0]?.cta || "SHOP NOW"} →
                          </T>
                        </View>
                      </View>
                      <View style={{ transform: [{ rotate: "9deg" }] }}>
                        <Art
                          p={{
                            id: "hero",
                            brand: "SNACK TIME",
                            color: "#e5ad21",
                            icon: "🍿",
                          }}
                        />
                      </View>
                    </Pressable>
                  </View>
                  {activeAddress && !serviceable && (
                    <Pressable
                      style={s.service}
                      onPress={() => go("addresses")}
                    >
                      <T bold style={{ fontSize: 13 }}>
                        We don't deliver to your area
                      </T>
                      <T style={{ fontSize: 11, marginTop: 5 }}>
                        Change your address to a supported delivery area →
                      </T>
                    </Pressable>
                  )}
                  <View style={s.sectionHeading}>
                    <T bold style={{ fontSize: 18 }}>
                      Trending In Your Area
                    </T>
                    <Pressable onPress={() => go("products")}>
                      <T style={{ color: C.blue, fontSize: 11 }}>See all →</T>
                    </Pressable>
                  </View>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={{ paddingLeft: 18, paddingRight: 5 }}
                  >
                    {home?.trending.map(card)}
                  </ScrollView>
                  <View style={s.sectionHeading}>
                    <T bold style={{ fontSize: 18 }}>
                      Shop by category
                    </T>
                    <Pressable onPress={() => go("categories")}>
                      <T style={{ color: C.blue, fontSize: 11 }}>See all →</T>
                    </Pressable>
                  </View>
                  <View style={s.categoryGrid}>
                    {home?.categories.map((c: Row) => (
                      <Pressable
                        style={s.category}
                        key={c.id}
                        onPress={() => {
                          setSearch("");
                          go("products", { category: c.id, name: c.name });
                        }}
                      >
                        <View
                          style={[s.categoryArt, { backgroundColor: c.color }]}
                        >
                          <T style={{ fontSize: 44 }}>{c.icon}</T>
                        </View>
                        <T
                          style={{
                            fontSize: 11,
                            textAlign: "center",
                            lineHeight: 17,
                            marginTop: 8,
                          }}
                        >
                          {c.name}
                        </T>
                      </Pressable>
                    ))}
                  </View>
                  <View style={s.offerBanner}>
                    <T bold style={{ fontSize: 20, color: C.blue }}>
                      More stock. More savings.
                    </T>
                    <T style={{ fontSize: 12, color: C.blue, marginTop: 8 }}>
                      Unlock wholesale prices for your everyday essentials.
                    </T>
                    <Button
                      title="Shop essentials"
                      onPress={() => {
                        setSearch("");
                        go("products", {
                          category: "staples",
                          name: "Daily essentials",
                        });
                      }}
                      style={{ marginTop: 18, alignSelf: "flex-start" }}
                    />
                  </View>
                  <Pressable
                    style={{ padding: 20 }}
                    onPress={() => go("request")}
                  >
                    <T bold style={{ color: C.blue, textAlign: "center" }}>
                      Can't find a product? Request it →
                    </T>
                  </Pressable>
                </>
              )}
              {screen === "categories" && (
                <>
                  <Pressable
                    style={s.categoryBanner}
                    onPress={() => {
                      setSearch("");
                      go("products", {
                        category: "beverages",
                        name: "Beverages",
                      });
                    }}
                  >
                    <T bold style={{ fontSize: 21, color: "white" }}>
                      MAUSAM CHAI KA,{"\n"}MAUKA BACHAT KA
                    </T>
                    <T bold style={{ fontSize: 29, color: "#ffde24" }}>
                      25% OFF
                    </T>
                  </Pressable>
                  <View style={s.categoryGrid}>
                    {home?.categories.map((c: Row) => (
                      <Pressable
                        style={s.category}
                        key={c.id}
                        onPress={() => {
                          setSearch("");
                          go("products", { category: c.id, name: c.name });
                        }}
                      >
                        <View
                          style={[
                            s.categoryArt,
                            { backgroundColor: c.color, height: 115 },
                          ]}
                        >
                          <T style={{ fontSize: 58 }}>{c.icon}</T>
                        </View>
                        <T
                          style={{
                            fontSize: 12,
                            textAlign: "center",
                            lineHeight: 19,
                            marginTop: 10,
                          }}
                        >
                          {c.name}
                        </T>
                      </Pressable>
                    ))}
                  </View>
                </>
              )}
              {(screen === "products" || screen === "wishlist") && (
                <>
                  <View
                    style={[
                      s.search,
                      { margin: 16, borderWidth: 1, borderColor: C.line },
                    ]}
                  >
                    <TextInput
                      accessibilityLabel="Search products"
                      placeholder="Search products"
                      style={s.searchInput}
                      value={search}
                      onChangeText={setSearch}
                      onSubmitEditing={doSearch}
                    />
                    <Pressable onPress={doSearch}>
                      <T style={{ color: C.blue }}>Search</T>
                    </Pressable>
                  </View>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={{
                      paddingHorizontal: 16,
                      gap: 8,
                      marginBottom: 16,
                    }}
                  >
                    {[
                      ["popular", "Popular"],
                      ["price-asc", "Price: Low to High"],
                      ["discount", "Best discounts"],
                    ].map(([v, l]) => (
                      <Pressable
                        key={v}
                        style={[
                          s.chip,
                          sort === v && {
                            borderColor: C.blue,
                            backgroundColor: "#edf3fc",
                          },
                        ]}
                        onPress={() => setSort(v)}
                      >
                        <T
                          style={{
                            fontSize: 11,
                            color: sort === v ? C.blue : C.muted,
                          }}
                        >
                          {l}
                        </T>
                      </Pressable>
                    ))}
                  </ScrollView>
                  {products === null ? (
                    <Busy />
                  ) : products.length ? (
                    <View style={s.productGrid}>
                      {products.map((p) => (
                        <View key={p.id} style={{ width: "48%" }}>
                          {card(p)}
                        </View>
                      ))}
                    </View>
                  ) : (
                    <Empty
                      title="No products found"
                      body="Try a different search or request the product you need."
                      action={
                        <Button
                          title="Request a product"
                          onPress={() => go("request")}
                        />
                      }
                    />
                  )}
                </>
              )}
              {screen === "product" &&
                (product ? (
                  <View style={{ padding: 18 }}>
                    <View style={[u.card, { alignItems: "center" }]}>
                      <Art p={product} large />
                    </View>
                    <T bold style={{ fontSize: 22, lineHeight: 29 }}>
                      {product.name}
                    </T>
                    <T style={[u.muted, { marginTop: 8 }]}>
                      {product.unit} · {product.brand}
                    </T>
                    <View style={[u.row, { marginVertical: 20 }]}>
                      <View>
                        <T bold style={{ fontSize: 25 }}>
                          {money(product.price)}
                        </T>
                        <T
                          style={{
                            fontSize: 12,
                            color: C.muted,
                            textDecorationLine: "line-through",
                            marginTop: 5,
                          }}
                        >
                          MRP {money(product.mrp)}
                        </T>
                      </View>
                      <View style={{ width: 116 }}>
                        <Quantity
                          disabled={busy}
                          count={count(product.id)}
                          limits={limitsFor(product)}
                          onChange={(n) => void quantity(product, n)}
                        />
                      </View>
                    </View>
                    <T
                      style={{
                        fontSize: 12,
                        color: product.stock ? C.green : "#bd454f",
                      }}
                    >
                      {product.stock
                        ? "In stock · Minimum " + product.minQty + " pack(s)"
                        : "Out of stock"}
                    </T>
                    <View style={u.line} />
                    <T bold>Product details</T>
                    <T
                      style={{
                        lineHeight: 23,
                        marginVertical: 14,
                        color: C.muted,
                      }}
                    >
                      {product.description}
                    </T>
                    <Button
                      title="♡ Save for later"
                      outline
                      onPress={() =>
                        void run(async () => {
                          const r = await api(
                            "/wishlist/" + product.id,
                            "POST",
                          );
                          notify(
                            r.saved
                              ? "Product saved"
                              : "Product removed from saved items",
                          );
                        })
                      }
                    />
                    <T bold style={u.heading}>
                      You may also like
                    </T>
                    <ScrollView horizontal>
                      {product.related.map(card)}
                    </ScrollView>
                  </View>
                ) : (
                  <Busy />
                ))}
              {screen === "cart" &&
                (cart.items.length ? (
                  <View style={{ padding: 18 }}>
                    <View style={[u.card, { backgroundColor: "#eef4fd" }]}>
                      <T style={{ color: C.blue, fontSize: 12 }}>
                        {cart.subtotal >= cart.freeDeliveryAbove
                          ? "Your order qualifies for free delivery!"
                          : `Add ${money(cart.freeDeliveryAbove - cart.subtotal)} more for free delivery`}
                      </T>
                    </View>
                    {cart.items.map((p: Row) => {
                      const lineMessage = cartLineMessage(
                        p.available,
                        p.quantity,
                        limitsOf(p),
                      );
                      return (
                        <View key={p.id} style={[u.card, u.row]}>
                          <View style={{ width: 80 }}>
                            <Art p={p} />
                          </View>
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <T style={{ fontSize: 12, lineHeight: 18 }}>
                              {p.name}
                            </T>
                            <T style={[u.muted, { marginTop: 6 }]}>{p.unit}</T>
                            <T bold style={{ marginVertical: 10 }}>
                              {money(p.price)}
                            </T>
                            {lineMessage && (
                              <T
                                accessibilityRole="alert"
                                style={{
                                  color: "#b43d4a",
                                  fontSize: 11,
                                  marginBottom: 8,
                                }}
                              >
                                {lineMessage}
                              </T>
                            )}
                            <View
                              style={{
                                flexDirection: "row",
                                flexWrap: "wrap",
                                alignItems: "center",
                                gap: 8,
                              }}
                            >
                              <View style={{ width: 108 }}>
                                <Quantity
                                  count={p.quantity}
                                  limits={limitsOf(p)}
                                  disabled={busy}
                                  onChange={(n) => void quantity(p, n)}
                                />
                              </View>
                              <Pressable
                                accessibilityRole="button"
                                accessibilityLabel={`Remove ${p.name} from cart`}
                                accessibilityState={{ disabled: busy }}
                                disabled={busy}
                                onPress={() => void quantity(p, 0)}
                                style={({ pressed }) => ({
                                  minHeight: 44,
                                  minWidth: 44,
                                  paddingHorizontal: 10,
                                  justifyContent: "center",
                                  alignItems: "center",
                                  opacity: busy ? 0.4 : pressed ? 0.6 : 1,
                                })}
                              >
                                <T
                                  bold
                                  style={{ color: "#b43d4a", fontSize: 12 }}
                                >
                                  Remove
                                </T>
                              </Pressable>
                            </View>
                          </View>
                        </View>
                      );
                    })}
                    <View style={u.card}>
                      <T bold style={{ marginBottom: 14 }}>
                        Apply a coupon
                      </T>
                      <View style={{ flexDirection: "row", gap: 8 }}>
                        <View style={{ flex: 1 }}>
                          <Input
                            aria-label="Coupon code"
                            placeholder="Enter coupon code"
                            value={coupon}
                            onChangeText={setCoupon}
                            autoCapitalize="characters"
                          />
                        </View>
                        <Button
                          title="Apply"
                          disabled={busy}
                          onPress={() =>
                            void run(async () =>
                              setCart(
                                await api("/cart/quote", "POST", {
                                  couponCode: coupon.toUpperCase(),
                                }),
                              ),
                            )
                          }
                          style={{ height: 47 }}
                        />
                      </View>
                      {coupons.map((c) => (
                        <Pressable
                          key={c.id}
                          style={{ paddingVertical: 8 }}
                          onPress={() =>
                            void run(async () => {
                              setCart(
                                await api("/cart/quote", "POST", {
                                  couponCode: c.code,
                                }),
                              );
                              setCoupon(c.code);
                            })
                          }
                        >
                          <T bold style={{ color: C.blue, fontSize: 12 }}>
                            {c.code} · {c.title}
                          </T>
                          <T
                            style={{
                              color: C.muted,
                              fontSize: 10,
                              marginTop: 5,
                            }}
                          >
                            Minimum order {money(c.minSpend)}
                          </T>
                        </Pressable>
                      ))}
                    </View>
                    <View style={u.card}>
                      <View style={u.row}>
                        <T bold>Delivery address</T>
                        <Pressable
                          onPress={() => go("addresses", { select: true })}
                        >
                          <T style={{ color: C.blue, fontSize: 12 }}>Change</T>
                        </Pressable>
                      </View>
                      <T
                        style={{ fontSize: 12, lineHeight: 22, marginTop: 12 }}
                      >
                        {activeAddress
                          ? activeAddress.name +
                            "\n" +
                            activeAddress.line1 +
                            ", " +
                            activeAddress.city +
                            " " +
                            activeAddress.pincode
                          : "Add an address to continue"}
                      </T>
                      {!serviceable && (
                        <T
                          style={{
                            color: "#bd4c54",
                            fontSize: 11,
                            marginTop: 10,
                          }}
                        >
                          Choose an address in a supported delivery area.
                        </T>
                      )}
                    </View>
                    <View style={u.card}>
                      <T bold style={{ marginBottom: 15 }}>
                        Payment method
                      </T>
                      {[["cod", "Cash on delivery"]].map(([v, l]) => (
                        <Pressable
                          key={v}
                          style={{
                            flexDirection: "row",
                            gap: 10,
                            paddingVertical: 12,
                          }}
                          onPress={() => {
                            setPayment(v);
                          }}
                        >
                          <T style={{ color: C.blue }}>
                            {payment === v ? "◉" : "○"}
                          </T>
                          <T>{l}</T>
                        </Pressable>
                      ))}
                    </View>
                    <View style={u.card}>
                      <T bold>Delivery within 24 hours of placing your order</T>
                      <T style={[u.muted, { marginTop: 8 }]}>
                        Cancel before dispatch (before Out for delivery).
                      </T>
                    </View>
                    <View style={u.card}>
                      <T bold style={{ marginBottom: 18 }}>
                        Bill details
                      </T>
                      {[
                        ["Item total", cart.subtotal],
                        ["Coupon savings", -cart.discount],
                        ["Delivery fee", cart.deliveryFee],
                        ["To pay", cart.total],
                      ].map(([k, v]) => (
                        <View key={k} style={[u.row, { marginBottom: 12 }]}>
                          <T>{k}</T>
                          <T bold>{money(v as number)}</T>
                        </View>
                      ))}
                    </View>
                    {cart.subtotal < cart.minOrder && (
                      <T style={{ color: "#ac5b20", marginBottom: 15 }}>
                        Minimum order is {money(cart.minOrder)}.
                      </T>
                    )}
                    {cart.items.some((p: Row) => !p.available) && (
                      <T
                        accessibilityRole="alert"
                        style={{ color: "#b43d4a", marginBottom: 15 }}
                      >
                        Update or remove the marked items to place your order.
                      </T>
                    )}
                    <Button
                      title={
                        (config.demoMode
                          ? "Place demo order · "
                          : "Place order · ") + money(cart.total)
                      }
                      disabled={
                        busy ||
                        hasPendingOrder ||
                        !serviceable ||
                        cart.subtotal < cart.minOrder ||
                        cart.items.some((p: Row) => !p.available)
                      }
                      onPress={() =>
                        void run(async () => {
                          let order;
                          try {
                            order = await placeOrder(user.id, {
                              addressId: selectedAddress,
                              paymentMethod: payment,
                              quoteId: cart.quoteId,
                              ...(cart.couponCode
                                ? { couponCode: cart.couponCode }
                                : {}),
                            });
                          } finally {
                            setHasPendingOrder(
                              !!(await pendingCheckout(user.id)),
                            );
                          }
                          await refresh();
                          notify("Order placed successfully");
                          go("order", { id: order.id });
                        })
                      }
                    />
                    <T
                      style={{
                        textAlign: "center",
                        fontSize: 10,
                        color: C.muted,
                        marginTop: 12,
                      }}
                    >
                      {config.demoMode
                        ? "Sample catalog · Demo login · Cash on delivery only"
                        : "Cash on delivery · Confirm your total before ordering"}
                    </T>
                  </View>
                ) : (
                  <Empty
                    icon="🛒"
                    title="Your cart is waiting"
                    body="Stock up on your shop's favourites."
                    action={
                      <Button
                        title="Start shopping"
                        onPress={() => go("home")}
                      />
                    }
                  />
                ))}
              {screen === "profile" && (
                <View style={{ padding: 18 }}>
                  {(config.authMode === "invite-password" ||
                    config.authMode === "supabase") && (
                    <Button
                      title="Change password"
                      outline
                      onPress={() => go("customer-password")}
                    />
                  )}
                  <View style={u.card}>
                    <T bold style={{ fontSize: 23 }}>
                      {user?.businessName || user?.name}
                    </T>
                    <T style={[u.muted, { marginTop: 8 }]}>
                      {[user?.phone && "+91 " + user.phone, user?.email]
                        .filter(Boolean)
                        .join(" · ")}
                    </T>
                    <Button
                      title="Edit your profile"
                      onPress={() => go("edit-profile")}
                      outline
                      style={{ marginTop: 20 }}
                    />
                  </View>
                  <T style={{ color: C.muted, margin: 14 }}>Your Information</T>
                  {[
                    ["♙", "Your Profile", "edit-profile"],
                    ["▢", "Your Orders", "orders"],
                    ["⌂", "Saved Address", "addresses"],
                    ["♡", "Saved Products", "wishlist"],
                  ].map(([icon, name, target]) => (
                    <Pressable
                      key={name}
                      style={s.menuRow}
                      onPress={() => go(target)}
                    >
                      <T style={s.menuIcon}>{icon}</T>
                      <T bold style={{ flex: 1 }}>
                        {name}
                      </T>
                      <T style={{ color: C.muted }}>›</T>
                    </Pressable>
                  ))}
                  <T style={{ color: C.muted, margin: 14, marginTop: 25 }}>
                    Other Information
                  </T>
                  {[
                    ["✓", "Shop Verification", "verification"],
                    ["♧", "Notifications", "notifications"],
                    ["☏", "Chat and Support", "support"],
                    ["+", "Request a Product", "request"],
                    ["▤", "Terms & Conditions", "page", "terms"],
                    ["▤", "Privacy Policy", "page", "privacy"],
                  ].map(([icon, name, target, id]) => (
                    <Pressable
                      key={name}
                      style={s.menuRow}
                      onPress={() => go(target, id ? { id } : undefined)}
                    >
                      <T style={s.menuIcon}>{icon}</T>
                      <T bold style={{ flex: 1 }}>
                        {name}
                      </T>
                      <T style={{ color: C.muted }}>›</T>
                    </Pressable>
                  ))}
                  {!productionBuild && (
                    <Pressable
                      style={s.menuRow}
                      onPress={() => setServer(true)}
                    >
                      <T style={s.menuIcon}>⚙</T>
                      <T bold>Server connection</T>
                    </Pressable>
                  )}
                  <Pressable
                    style={s.menuRow}
                    onPress={() =>
                      confirmAction(
                        "Sign out of Kirana Quick?",
                        () =>
                          void run(async () => {
                            await logout();
                            setSigned(false);
                            setRoute({ screen: "home" });
                            setHistory([]);
                          }),
                      )
                    }
                  >
                    <T style={s.menuIcon}>↪</T>
                    <T bold>Logout</T>
                  </Pressable>
                  <T
                    style={{
                      textAlign: "center",
                      color: C.muted,
                      fontSize: 11,
                      marginTop: 30,
                    }}
                  >
                    Kirana Quick · {config.demoMode ? "Demo" : "Customer app"}
                  </T>
                </View>
              )}
              {screen === "addresses" && <Addresses {...props} />}
              {screen === "orders" && <Orders {...props} />}
              {screen === "order" && <OrderDetail {...props} />}
              {screen === "wallet" && <Wallet {...props} />}
              {screen === "support" && <Support {...props} />}
              {screen === "customer-password" &&
                config.authMode === "supabase" && (
                  <SupabaseChangePassword
                    email={user?.email ?? ""}
                    onDone={() => {
                      notify(
                        "Password changed. Other devices were signed out.",
                      );
                      back();
                    }}
                  />
                )}
              {screen === "customer-password" &&
                config.authMode === "invite-password" && (
                  <ChangeCustomerPassword
                    onSession={async (token) => {
                      await setSession(token);
                    }}
                  />
                )}
              {screen === "edit-profile" && <EditProfile {...props} />}
              {screen === "request" && <RequestProduct {...props} />}
              {screen === "page" && <ContentPage {...props} />}
              {screen === "verification" && <Verification {...props} />}
              {screen === "referrals" && <Referrals {...props} />}
              {screen === "notifications" && <Notifications {...props} />}
            </ScrollView>
            {cart.items.length > 0 &&
              [
                "home",
                "products",
                "product",
                "categories",
                "wishlist",
              ].includes(screen) && (
                <Pressable style={s.cartBar} onPress={() => go("cart")}>
                  <T bold style={{ color: "white", fontSize: 12 }}>
                    {cart.items.reduce(
                      (n: number, p: Row) => n + p.quantity,
                      0,
                    )}{" "}
                    items · {money(cart.total)}
                  </T>
                  <T bold style={{ color: "white", fontSize: 12 }}>
                    View cart →
                  </T>
                </Pressable>
              )}
            {["home", "categories", "orders", "wallet"].includes(screen) && (
              <View style={s.tabs}>
                {[
                  ["⌂", "Home", "home"],
                  ["▦", "Category", "categories"],
                  ["🛒", "Cart", "cart"],
                  ["↻", "Reorder", "orders"],
                  ["▣", "Orders", "orders"],
                ].map(([icon, name, target], i) => (
                  <Pressable
                    key={name}
                    accessibilityLabel={name}
                    style={s.tab}
                    onPress={() => {
                      setHistory([]);
                      setRoute({
                        screen: target,
                        params: i === 3 ? { reorder: true } : undefined,
                      });
                    }}
                  >
                    <T
                      style={{
                        fontSize: 25,
                        color: screen === target ? C.blue : "#84969f",
                      }}
                    >
                      {icon}
                    </T>
                    <T
                      style={{
                        fontSize: 10,
                        color: screen === target ? C.blue : "#84969f",
                        marginTop: 5,
                      }}
                    >
                      {name}
                    </T>
                  </Pressable>
                ))}
              </View>
            )}
          </>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#fff" },
  frame: {
    flex: 1,
    width: "100%",
    maxWidth: 520,
    alignSelf: "center",
    backgroundColor: C.bg,
  },
  login: { flexGrow: 1, backgroundColor: "white" },
  loginArt: {
    backgroundColor: "#edf3fd",
    alignItems: "center",
    paddingTop: 35,
    borderBottomLeftRadius: 45,
    borderBottomRightRadius: 45,
  },
  logo: {
    backgroundColor: "white",
    width: 77,
    height: 77,
    borderRadius: 23,
    alignItems: "center",
    justifyContent: "center",
  },
  loginPacks: { flexDirection: "row", gap: 15, marginVertical: 22 },
  demo: {
    backgroundColor: "#edf3fc",
    padding: 12,
    borderRadius: 8,
    marginBottom: 18,
  },
  error: { padding: 14, backgroundColor: "#fff0f0", zIndex: 10 },
  notice: { padding: 13, backgroundColor: "#e8f6ed" },
  topbar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingHorizontal: 15,
    paddingVertical: 10,
    backgroundColor: "white",
    borderBottomWidth: 1,
    borderColor: C.line,
  },
  homeHeader: {
    backgroundColor: C.purple,
    paddingTop: 22,
    paddingHorizontal: 18,
  },
  round: {
    height: 35,
    width: 35,
    borderRadius: 20,
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
  },
  search: {
    backgroundColor: "white",
    borderRadius: 10,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    marginVertical: 20,
    height: 49,
    gap: 10,
  },
  searchInput: {
    fontFamily: "Inter",
    fontSize: 13,
    flex: 1,
    height: "100%",
    outlineWidth: 0,
  } as any,
  banner: {
    minHeight: 185,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingBottom: 18,
  },
  shopNow: {
    backgroundColor: "#341460",
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 5,
    alignSelf: "flex-start",
    marginTop: 14,
    borderWidth: 1,
    borderColor: "#aa843e",
  },
  sectionHeading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 18,
    marginTop: 26,
    marginBottom: 20,
  },
  categoryGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    paddingHorizontal: 15,
    gap: 14,
  },
  category: { width: "30%", marginBottom: 20 },
  categoryArt: {
    height: 92,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
  },
  offerBanner: {
    backgroundColor: "#e4edf9",
    margin: 18,
    padding: 22,
    borderRadius: 15,
  },
  categoryBanner: {
    margin: 18,
    padding: 20,
    borderRadius: 15,
    backgroundColor: "#347032",
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 10,
  },
  service: { backgroundColor: "#fff9d9", padding: 16 },
  chip: {
    borderWidth: 1,
    borderColor: "#dddfe6",
    backgroundColor: "white",
    padding: 10,
    borderRadius: 8,
  },
  productGrid: {
    paddingHorizontal: 18,
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    gap: 10,
  },
  menuRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 13,
    paddingVertical: 16,
    paddingHorizontal: 8,
  },
  menuIcon: {
    backgroundColor: "#e5e8f1",
    width: 32,
    height: 32,
    textAlign: "center",
    lineHeight: 32,
    borderRadius: 16,
    fontSize: 20,
  },
  cartBar: {
    backgroundColor: C.green,
    marginHorizontal: 12,
    marginBottom: 8,
    borderRadius: 9,
    padding: 17,
    flexDirection: "row",
    justifyContent: "space-between",
  },
  tabs: {
    flexDirection: "row",
    justifyContent: "space-around",
    backgroundColor: "white",
    borderTopWidth: 1,
    borderColor: C.line,
    paddingTop: 12,
    paddingBottom: 8,
  },
  tab: { alignItems: "center", justifyContent: "center", width: "20%" },
  cashback: {
    width: 57,
    height: 57,
    borderRadius: 30,
    backgroundColor: C.purple,
    borderWidth: 2,
    borderColor: "#e8b829",
    justifyContent: "center",
    marginTop: -14,
  },
});
