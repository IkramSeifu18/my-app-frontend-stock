import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';


export default function SortControls() {
     return (
        <View style={styles.container}>
        <Text style={styles.label}>Sort</Text>
        <Pressable style={styles.sortButton}>
            <Text style={styles.buttonText}>Product</Text>
            <Ionicons name="arrow-up" size={12} color="334155" />
        </Pressable>

        <Pressable style={styles.sortButton}>
    <Text style={styles.buttonText}>Category</Text>
    <Ionicons name="chevron-down" size={12} color="#334155" />
        </Pressable>
        
        </View>

      );
}           

        
 const styles = StyleSheet.create({
    container: {
  flexDirection: 'row',
  alignItems: 'center',
  gap: 8,
},

sortButton: {
  flexDirection: 'row',
  alignItems: 'center',
  gap: 4,
  paddingHorizontal: 10,
  paddingVertical: 6,
  borderWidth: 1,
  borderColor: '#CBD5E1',
  borderRadius: 8,
  backgroundColor: '#FFFFFF',
},

label: {
  fontSize: 12,
  color: '#334155',
},

buttonText: {
  fontSize: 12,
  color: '#334155',
},
 })