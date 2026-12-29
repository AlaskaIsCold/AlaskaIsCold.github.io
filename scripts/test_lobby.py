import unittest
from lobby import ASSETS, clean, crn_rows, epoch, gif_ok, nws_value, parse_area_forecast, put, road_kind, stamp

class Tests(unittest.TestCase):
    def test_conversion(self):
        self.assertEqual(nws_value('temperature',{'unitCode':'wmoUnit:degC','value':20}),68)
        self.assertEqual(nws_value('wind',{'unitCode':'wmoUnit:km_h-1','value':16.0934}),10)
        self.assertEqual(nws_value('gust',{'unitCode':'wmoUnit:m_s-1','value':5}),11.2)
        self.assertEqual(nws_value('humidity',{'unitCode':'wmoUnit:percent','value':0}),0)
        self.assertIsNone(nws_value('wind',{'unitCode':'wmoUnit:unknown','value':100}))
        self.assertIsNone(nws_value('temperature',{'unitCode':'wmoUnit:degC','value':22,'qualityControl':'Z'}))
        self.assertIsNone(clean('humidity',float('nan')))

    def test_timestamp_selection(self):
        now=epoch('2026-12-13T00:00:00+00:00')
        fields={}
        put(fields,'temperature',65,stamp(now-60),'NWS',now)
        put(fields,'temperature',70,stamp(now-600),'CRN',now)
        put(fields,'temperature',None,stamp(now),'NWS',now)
        put(fields,'temperature',99,stamp(now+600),'CRN',now)
        self.assertEqual(fields['temperature']['value'],65)
        put(fields,'temperature',66,stamp(now),'CRN',now)
        self.assertEqual(fields['temperature']['source'],'CRN')

    def test_crn_flags_and_units(self):
        row=b'53139 20200101 0100 20191231 1700 2.623 -117.14 36.60 16.5 0.0 0 0 11.6 C 0 16 0 -99.000 -9999.0 951 0 1.00 0'
        fields=crn_rows(row)
        self.assertEqual(fields['temperature']['value'],61.7)
        self.assertEqual(fields['humidity']['value'],16)
        self.assertEqual(fields['wind']['value'],2.2)
        self.assertNotIn('gust',fields)
        self.assertNotIn('wind',crn_rows(row[:-1]+b'1'))
        self.assertEqual(crn_rows(b'broken\n'),{})

    def test_area_forecast_uses_the_park_zone(self):
        props={'zone':'https://api.weather.gov/zones/forecast/CAZ522',
               'updated':'2020-12-12T15:51:00-08:00',
               'periods':[{'name':' Tonight ','detailedForecast':' Clear. '}]}
        self.assertEqual(parse_area_forecast(props)['periods'],[{'name':'Tonight','detailedForecast':'Clear.'}])
        with self.assertRaises(ValueError):
            parse_area_forecast({**props,'zone':'https://api.weather.gov/zones/forecast/CAZ521'})
        with self.assertRaises(ValueError):
            parse_area_forecast({**props,'periods':[]})
        with self.assertRaises(ValueError):
            parse_area_forecast({**props,'updated':'unknown'})

    def test_radar_image_validation(self):
        sample = (ASSETS.parent.parent / "scripts" / "test-data" / "radar-demo.gif").read_bytes()
        self.assertTrue(gif_ok(sample))
        self.assertFalse(gif_ok(sample[:-1]))
        self.assertFalse(gif_ok(b"<html>bad radar request</html>"))

    def test_roads_conservative(self):
        self.assertEqual(road_kind('Closed'),'closed')
        self.assertEqual(road_kind('Admin'),'restricted')
        self.assertEqual(road_kind('Open'),'open')
        for v in (None,'Unknown','Existing','Northbound only'):
            self.assertEqual(road_kind(v),'unknown')

if __name__=='__main__':
    unittest.main()
