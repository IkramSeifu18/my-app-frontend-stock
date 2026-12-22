import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, TextInput, View } from "react-native";


export default function SearchField() {
  return (
    <View style={styles.container}>
      <Ionicons name="search-outline" size={20} color="#9CA3AF" />
      <TextInput style={styles.placeholder} placeholder="Search products..." />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
  width: '100%',
  height: 40,
  flexDirection: 'row',
  alignItems: 'center',
  backgroundColor: '#FFFFFF',
  borderWidth: 1,
  borderColor: '#CBD5E1',
  borderRadius: 8,
  paddingHorizontal: 10,
  

  },
  placeholder: {
   flex: 1,
  fontSize: 14,
  color: '#94A3B8',
  marginLeft: 8,
  paddingVertical: 0,
  },
});
