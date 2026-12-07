# Bowl names without sponsors. Bowls named only for a sponsor use their city.
PLAIN = {
 "IS4S Salute to Veterans Bowl": "Salute to Veterans Bowl", "TransPerfect San Juan Bowl": "San Juan Bowl",
 "CURE Auto Insurance Boca Raton Bowl": "Boca Raton Bowl", "Union Home Mortgage Gasparilla Bowl": "Gasparilla Bowl",
 "Famous Idaho Potato Bowl": "Idaho Potato Bowl", "Sanders Grossman Law Puerto Rico Bowl": "Puerto Rico Bowl",
 "StaffDNA Cure Bowl": "Cure Bowl", "Radiance Technologies Independence Bowl": "Independence Bowl",
 "AWM New Orleans Bowl": "New Orleans Bowl", "Lockheed Martin Armed Forces Bowl": "Armed Forces Bowl",
 "San Diego County Credit Union Poinsettia Bowl": "Poinsettia Bowl", "Isleta New Mexico Bowl": "New Mexico Bowl",
 "Sheraton Hawaiʻi Bowl": "Hawaii Bowl", "Bad Boy Mowers Pinstripe Bowl": "Pinstripe Bowl", "Wasabi Fenway Bowl": "Fenway Bowl",
 "Duke's Mayo Bowl": "Charlotte Bowl", "68 Ventures Bowl": "Mobile Bowl", "Freedom Mortgage Military Bowl": "Military Bowl",
 "The Onion Holiday Bowl": "Holiday Bowl", "JLab Birmingham Bowl": "Birmingham Bowl", "Pop-Tarts Bowl": "Orlando Bowl",
 "Valero Alamo Bowl": "Alamo Bowl", "TaxSlayer Gator Bowl": "Gator Bowl", "Liberty Mutual Music City Bowl": "Music City Bowl",
 "Vrbo Fiesta Bowl": "Fiesta Bowl", "ReliaQuest Bowl": "Tampa Bowl", "Old El Paso Sun Bowl": "Sun Bowl",
 "Kinder's Texas Bowl": "Texas Bowl", "Goodyear Cotton Bowl Classic": "Cotton Bowl", "Chick-fil-A Peach Bowl": "Peach Bowl",
 "Ethos Citrus Bowl": "Citrus Bowl", "SERVPRO First Responder Bowl": "First Responder Bowl", "Snoop Dogg Arizona Bowl": "Arizona Bowl",
 "AutoZone Liberty Bowl": "Liberty Bowl", "Capital One Orange Bowl": "Orange Bowl", "Allstate Sugar Bowl": "Sugar Bowl",
}
def plain(name):
    for k, v in PLAIN.items():
        name = name.replace(k, v)
    return name
