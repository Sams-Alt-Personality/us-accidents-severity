"""Clean the US Accidents data as in the paper and write a small sample for the app.

Usage: python dataset/preprocess.py <US_Accidents_March23.csv> [output.csv] [rows]

Steps (same order and seeds as the experiments):
1. Keep accidents that started in 2022-2023.
2. Draw a stratified sample of 300,000 records (seed 42).
3. Drop records with missing values and durations above 1440 minutes.
4. Add the six temporal features.
The sample is then drawn from the cleaned records, stratified by severity.
"""
import sys

import pandas as pd
from sklearn.model_selection import train_test_split

BOOLEANS = ['Amenity', 'Bump', 'Crossing', 'Give_Way', 'Junction', 'No_Exit', 'Railway',
            'Roundabout', 'Station', 'Stop', 'Traffic_Calming', 'Traffic_Signal', 'Turning_Loop']
# Every column here takes part in step 3, so records missing any of them are dropped.
COLUMNS = ['ID', 'Severity', 'Start_Time', 'End_Time', 'Start_Lat', 'Start_Lng', 'Distance(mi)',
           'Street', 'City', 'County', 'State', 'Zipcode', 'Timezone', 'Airport_Code',
           'Temperature(F)', 'Wind_Chill(F)', 'Humidity(%)', 'Pressure(in)', 'Visibility(mi)',
           'Wind_Direction', 'Wind_Speed(mph)', 'Precipitation(in)', 'Weather_Condition',
           *BOOLEANS,
           'Sunrise_Sunset', 'Civil_Twilight', 'Nautical_Twilight', 'Astronomical_Twilight']
# Street, ZIP code and the other unused location columns are left out of the sample.
OUTPUT = ['ID', 'Severity', 'Start_Time', 'City', 'Start_Lat', 'Start_Lng', 'State', 'Timezone',
          'Temperature(F)', 'Wind_Chill(F)', 'Humidity(%)', 'Pressure(in)', 'Visibility(mi)',
          'Wind_Direction', 'Wind_Speed(mph)', 'Precipitation(in)', 'Weather_Condition',
          *BOOLEANS,
          'Sunrise_Sunset', 'Civil_Twilight', 'Nautical_Twilight', 'Astronomical_Twilight',
          'Month', 'Hour', 'DayOfWeek', 'Is_Weekend', 'Season', 'Is_Rush_Hour']
SEASONS = {12: 'Winter', 1: 'Winter', 2: 'Winter', 3: 'Spring', 4: 'Spring', 5: 'Spring',
           6: 'Summer', 7: 'Summer', 8: 'Summer', 9: 'Fall', 10: 'Fall', 11: 'Fall'}


def load(path):
    parts = []
    for chunk in pd.read_csv(path, usecols=COLUMNS, chunksize=200_000, low_memory=False):
        for column in ('Start_Time', 'End_Time'):
            chunk[column] = pd.to_datetime(chunk[column], format='mixed', errors='coerce')
        parts.append(chunk[chunk['Start_Time'].dt.year.isin([2022, 2023])])
    return pd.concat(parts, ignore_index=True)


def clean(df):
    df = df.dropna()
    minutes = (df['End_Time'] - df['Start_Time']).dt.total_seconds() / 60
    return df[minutes <= 1440].copy()


def add_temporal_features(df):
    start = df['Start_Time'].dt
    df['Month'], df['Hour'], df['DayOfWeek'] = start.month, start.hour, start.dayofweek
    df['Is_Weekend'] = (df['DayOfWeek'] >= 5).astype(int)
    df['Season'] = df['Month'].map(SEASONS)
    df['Is_Rush_Hour'] = ((df['Is_Weekend'] == 0)
                          & df['Hour'].isin([7, 8, 9, 16, 17, 18])).astype(int)
    df[BOOLEANS] = df[BOOLEANS].astype(int)
    return df


def main():
    source = sys.argv[1]
    target = sys.argv[2] if len(sys.argv) > 2 else 'dataset/us_accidents_sample.csv'
    rows = int(sys.argv[3]) if len(sys.argv) > 3 else 2000

    df = load(source)
    print('Started in 2022-2023:', len(df))
    df, _ = train_test_split(df, train_size=300_000, stratify=df['Severity'], random_state=42)
    df = add_temporal_features(clean(df))
    print('After cleaning:', len(df))
    sample, _ = train_test_split(df, train_size=rows, stratify=df['Severity'], random_state=42)
    sample = sample.sort_values('Start_Time')
    sample['Start_Time'] = sample['Start_Time'].dt.strftime('%Y-%m-%d %H:%M:%S')
    sample[OUTPUT].to_csv(target, index=False, lineterminator='\n')
    print('Sample classes:', sample['Severity'].value_counts().sort_index().to_dict())


if __name__ == '__main__':
    main()
