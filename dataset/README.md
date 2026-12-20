# Dataset

| File | Contents |
|---|---|
| `us_accidents_sample.csv` | 2,000 records for the app's records page, stratified by severity (39 / 1,837 / 78 / 46 for severity 1 to 4) |
| `sample_inputs.csv` | One row with the 36 model inputs |
| `preprocess.py` | Cleans the full dataset and creates the sample |

## Source

[US Accidents (March 2023)](https://www.kaggle.com/datasets/sobhanmoosavi/us-accidents) by Sobhan Moosavi. The full CSV is about 3 GB, so it is not stored here. The dataset page lists the terms of use; check them before you reuse the data. If you use it, cite:

- S. Moosavi et al., "A countrywide traffic accident dataset," 2019, arXiv:1906.05409.
- S. Moosavi et al., "Accident risk prediction based on heterogeneous sparse data: New dataset and insights," ACM SIGSPATIAL, 2019.

## Recreate the sample

Download the full CSV from Kaggle, then run this from the project root with the packages in `ml-service/requirements.txt` installed:

```
python dataset/preprocess.py US_Accidents_March23.csv
```

The script keeps accidents from 2022 and 2023 (2,009,085), draws a stratified sample of 300,000, removes incomplete records and durations over 1,440 minutes (277,506 left), adds the temporal features and writes 2,000 records. The random seed is 42.

The sample is drawn from all cleaned records, so it can include training records. Do not use it to measure accuracy.

## Data dictionary

| Column | Meaning | Model input |
|---|---|---|
| `ID` | Record ID in the source dataset | No |
| `Severity` | Impact on traffic, 1 (least) to 4 (greatest). The value to predict | Target |
| `Start_Time` | Local time when the accident started | No |
| `City` | City | No |
| `Start_Lat`, `Start_Lng` | Location in degrees | Yes |
| `State`, `Timezone` | Two-letter state code and time zone | Yes |
| `Temperature(F)`, `Wind_Chill(F)` | Degrees Fahrenheit | Yes |
| `Humidity(%)` | Percent | Yes |
| `Pressure(in)` | Inches of mercury | Yes |
| `Visibility(mi)` | Miles | Yes |
| `Wind_Direction`, `Wind_Speed(mph)` | Compass direction and miles per hour | Yes |
| `Precipitation(in)` | Inches | Yes |
| `Weather_Condition` | Weather description | Yes |
| `Amenity`, `Bump`, `Crossing`, `Give_Way`, `Junction`, `No_Exit`, `Railway`, `Roundabout`, `Station`, `Stop`, `Traffic_Calming`, `Traffic_Signal`, `Turning_Loop` | 1 if the feature is near the accident, otherwise 0 | Yes |
| `Sunrise_Sunset`, `Civil_Twilight`, `Nautical_Twilight`, `Astronomical_Twilight` | `Day` or `Night` | Yes |
| `Month`, `Hour`, `DayOfWeek` | 1 to 12, 0 to 23, and 0 (Monday) to 6 (Sunday) | Yes |
| `Is_Weekend` | 1 on Saturday and Sunday | Yes |
| `Season` | Winter (Dec to Feb), Spring, Summer or Fall | Yes |
| `Is_Rush_Hour` | 1 on weekdays for hours 7, 8, 9, 16, 17 and 18 | Yes |
