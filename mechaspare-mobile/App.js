import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Provider as PaperProvider } from 'react-native-paper';
import { StatusBar } from 'react-native';
import Icon from 'react-native-vector-icons/MaterialIcons';

// Screens
import LoginScreen from './src/screens/auth/LoginScreen';
import RegisterScreen from './src/screens/auth/RegisterScreen';
import HomeScreen from './src/screens/home/HomeScreen';
import ServiceRequestScreen from './src/screens/service/ServiceRequestScreen';
import TrackingScreen from './src/screens/service/TrackingScreen';
import SparePartsScreen from './src/screens/spareparts/SparePartsScreen';
import ProductDetailScreen from './src/screens/spareparts/ProductDetailScreen';
import CartScreen from './src/screens/cart/CartScreen';
import ProfileScreen from './src/screens/profile/ProfileScreen';
import SettingsScreen from './src/screens/settings/SettingsScreen';
import ServiceHistoryScreen from './src/screens/history/ServiceHistoryScreen';

// Mechanic Screens
import MechanicDashboardScreen from './src/screens/mechanic/DashboardScreen';
import MechanicJobsScreen from './src/screens/mechanic/JobsScreen';
import MechanicActiveJobScreen from './src/screens/mechanic/ActiveJobScreen';
import MechanicEarningsScreen from './src/screens/mechanic/EarningsScreen';
import MechanicProfileScreen from './src/screens/mechanic/ProfileScreen';

// Context
import { AuthProvider, useAuth } from './src/context/AuthContext';
import { CartProvider } from './src/context/CartContext';
import { LocationProvider } from './src/context/LocationContext';

const Stack = createStackNavigator();
const Tab = createBottomTabNavigator();

// Customer Tab Navigator
const CustomerTabNavigator = () => {
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        tabBarIcon: ({ focused, color, size }) => {
          let iconName;

          if (route.name === 'Home') {
            iconName = 'home';
          } else if (route.name === 'Services') {
            iconName = 'build';
          } else if (route.name === 'SpareParts') {
            iconName = 'car-repair';
          } else if (route.name === 'Cart') {
            iconName = 'shopping-cart';
          } else if (route.name === 'Profile') {
            iconName = 'person';
          }

          return <Icon name={iconName} size={size} color={color} />;
        },
        tabBarActiveTintColor: '#2563eb',
        tabBarInactiveTintColor: 'gray',
        headerShown: false,
      })}
    >
      <Tab.Screen name="Home" component={HomeScreen} />
      <Tab.Screen name="Services" component={ServiceRequestScreen} />
      <Tab.Screen name="SpareParts" component={SparePartsScreen} />
      <Tab.Screen name="Cart" component={CartScreen} />
      <Tab.Screen name="Profile" component={ProfileScreen} />
    </Tab.Navigator>
  );
};

// Mechanic Tab Navigator
const MechanicTabNavigator = () => {
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        tabBarIcon: ({ focused, color, size }) => {
          let iconName;

          if (route.name === 'Dashboard') {
            iconName = 'dashboard';
          } else if (route.name === 'Jobs') {
            iconName = 'work';
          } else if (route.name === 'Earnings') {
            iconName = 'attach-money';
          } else if (route.name === 'Profile') {
            iconName = 'person';
          }

          return <Icon name={iconName} size={size} color={color} />;
        },
        tabBarActiveTintColor: '#2563eb',
        tabBarInactiveTintColor: 'gray',
        headerShown: false,
      })}
    >
      <Tab.Screen name="Dashboard" component={MechanicDashboardScreen} />
      <Tab.Screen name="Jobs" component={MechanicJobsScreen} />
      <Tab.Screen name="Earnings" component={MechanicEarningsScreen} />
      <Tab.Screen name="Profile" component={MechanicProfileScreen} />
    </Tab.Navigator>
  );
};

// Main App Navigator
const AppNavigator = () => {
  const { user, isAuthenticated } = useAuth();

  return (
    <NavigationContainer>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        {!isAuthenticated ? (
          // Auth Stack
          <>
            <Stack.Screen name="Login" component={LoginScreen} />
            <Stack.Screen name="Register" component={RegisterScreen} />
          </>
        ) : user?.role === 'mechanic' ? (
          // Mechanic Stack
          <>
            <Stack.Screen name="MechanicTabs" component={MechanicTabNavigator} />
            <Stack.Screen name="ActiveJob" component={MechanicActiveJobScreen} />
            <Stack.Screen name="Settings" component={SettingsScreen} />
          </>
        ) : (
          // Customer Stack
          <>
            <Stack.Screen name="CustomerTabs" component={CustomerTabNavigator} />
            <Stack.Screen name="Tracking" component={TrackingScreen} />
            <Stack.Screen name="ProductDetail" component={ProductDetailScreen} />
            <Stack.Screen name="ServiceHistory" component={ServiceHistoryScreen} />
            <Stack.Screen name="Settings" component={SettingsScreen} />
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
};

// Main App Component
const App = () => {
  return (
    <PaperProvider>
      <AuthProvider>
        <CartProvider>
          <LocationProvider>
            <StatusBar barStyle="dark-content" backgroundColor="#ffffff" />
            <AppNavigator />
          </LocationProvider>
        </CartProvider>
      </AuthProvider>
    </PaperProvider>
  );
};

export default App;

